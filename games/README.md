# Daily scorecard

A friends-only page on your static site: sign in, paste daily puzzle results, see a shared leaderboard.
Plain HTML, CSS and JavaScript. No npm and no build step. Firebase (free Spark plan) stores accounts and scores.

## What's in the folder

| File | What it does |
|---|---|
| `index.html`, `js/auth.js` | Sign in, create account (needs the invite code), password reset |
| `dashboard.html`, `js/dashboard.js` | Paste box that detects the game, plus the game list with Play links |
| `leaderboard.html`, `js/leaderboard.js` | Players as rows, games as columns, with a Latest / Average / Wins / Streak toggle |
| `js/games.js` | **The game list and the share-text parsers.** Add or remove games here. |
| `js/scoring.js` | Leaderboard math (latest, average, wins, streak, who gets circled) |
| `js/firebase-config.js` | Your project's config. You paste this in during step 3. |
| `js/firebase.js`, `js/ui.js` | Loads the Firebase SDK from Google's CDN, plus shared helpers |
| `firestore.rules` | Database security rules. This file is what actually keeps the data private. |
| `css/style.css` | Styling, with light and dark mode |

## Setup (about 15 minutes, done once)

1. **Create the project.** Go to <https://console.firebase.google.com> and click *Create a project*.
   You can turn Google Analytics off; nothing here uses it.

2. **Turn on email/password sign-in.** Go to *Build → Authentication → Get started → Sign-in method*,
   choose *Email/Password*, and enable the first toggle only. You don't need "Email link".
   *Why:* this gives you login, password hashing, and "forgot password" emails without any code of your own.

3. **Register the web app and copy its config.** Go to *Project settings (gear icon) → Your apps*, click the `</>` icon,
   and give it any nickname. Do **not** tick Firebase Hosting, since your site is already hosted.
   Copy the `firebaseConfig = { ... }` values into `js/firebase-config.js`.
   *Why it's fine that these values are public:* they only identify your project to Google. Access is controlled by the
   rules in step 6, not by keeping this file secret.

4. **Create the database.** Go to *Build → Firestore Database → Create database*, pick the *Standard* edition and
   *production mode*, and choose a location near you and your friends (e.g. a US multi-region).
   The location can't be changed later.
   *Why production mode:* it starts locked, so nothing is readable until the rules you publish allow it.

5. **Add the invite code.** In *Firestore → Data*, click *Start collection* and fill in:
   - Collection ID: `config`
   - Document ID: `invite`
   - Field: `code`, type string, value: whatever code you'll share (e.g. `krill-and-chill-2027`)

6. **Publish the rules.** In *Firestore → Rules*, replace everything with the contents of `firestore.rules` and click *Publish*.
   *Why:* this is the step that checks the invite code on Google's servers. It also stops anyone from editing
   someone else's scores and keeps everything hidden from people who aren't members.

7. **Allow your domain.** In *Authentication → Settings → Authorized domains*, add your site's domain
   (e.g. `yourname.github.io` or your custom domain). `localhost` is already listed.

8. **Deploy.** Copy this whole folder into your site's repo, for example as `/games/`, then commit and push.
   The page will live at `https://<your-site>/games/`.

9. **Test it yourself first.** Create your own account with the invite code. Then try creating a second
   account with a wrong code; it should say the code doesn't match. Paste a result, open the leaderboard,
   and send the link and code to your friends.

**Testing on your laptop before deploying:** in the folder, run `python3 -m http.server 8000` and open
<http://localhost:8000>. Opening the HTML file directly (`file://`) won't work, because browsers block JavaScript
modules there.

## Ongoing upkeep (mostly none)

- **Forgotten passwords:** friends use "Forgot your password?". Reset emails sometimes land in spam.
  You can change the sender name and wording under *Authentication → Templates*.
- **Invite code leaked:** change `config/invite → code` in the console. Existing members aren't affected.
- **Removing someone:** delete their document in `users`. They lose access to everything, and their scores
  stop showing on the leaderboard. To delete their login as well, use *Authentication → Users*.
- **Free-tier limits:** 50K reads and 20K writes per day. Each leaderboard visit reads every score once, so you'd
  need years of data from a large group before this matters. If it ever does, the fix is to limit the
  leaderboard query to recent puzzles.

## Games and parsers

Each game in `js/games.js` has a `parse()` that reads its share text. Parsers marked "confirmed" below were tested
against real share text. The others were written from known examples and need one real paste to confirm.
The raw pasted text is saved with every score, so if a parser needs fixing later, no data is lost.

| Game | Score | Better | Parser |
|---|---|---|---|
| Quordle | total guesses (missed board = 10) | lower | from known format |
| Octordle | its own `Score:` (missed board = 14) | lower | from a real published example |
| Connections | mistakes | lower | from known format |
| Waffle | stars left | higher | from known format |
| Nerdle | guesses | lower | confirmed |
| Worldle | guesses | lower | from known format |
| Globle | guesses (keyed by date) | lower | confirmed |
| Tradle | guesses | lower | confirmed |
| Flagle | guesses (X = 7) | lower | confirmed |
| Travle | extra guesses | lower | from memory, needs a real sample |
| TimeGuessr | points out of 50,000 | higher | from memory, needs a real sample |
| Farflung | km | higher | confirmed |
| Krillion | points | higher | share format unknown; points can be typed in manually |
| Minellion | points | higher | share format unknown; points can be typed in manually |
| Murdle | solve time (any ❌ = unsolved) | lower | confirmed |

Losses always rank below wins in the Latest view, whatever the number says.

**Adding a game:** copy an entry in `GAMES`, give it a new `id`, `url`, `unit`, and `better` (`'low'` or `'high'`),
and write its `parse()`. Nothing else needs changing, and the rules accept any game id.
