import { ACTION_CODES, EFFECT_TYPES } from './logic/actionEffectRegistry.js';

const makePlainCard = (id, name, spec = {}) => Object.freeze({
  id,
  type: "plain",
  name,
  ...spec
});

const makeDrinkOutcome = (amount, who = "You") => {
  if (typeof amount === "number") return { who, kind: "drink", amount };
  const kind = amount === "Shot+Shotgun" ? "shot_combo" : amount.toLowerCase();
  return { who, kind };
};

const makeDrinkCard = (id, name, amount, scope = "self") =>
  makePlainCard(id, name, {
    drink: { scope, amount },
    outcomes: [makeDrinkOutcome(amount, scope === "all" ? "Everyone" : "You")]
  });

const makeGiveCard = (id, name, amount) =>
  makePlainCard(id, name, {
    give: { amount },
    outcomes: [{ who: "You", kind: "give", amount }]
  });

const makeMixCard = (id, name, drinkAmount, giveAmount) =>
  makePlainCard(id, name, {
    drink: { scope: "self", amount: drinkAmount },
    give: { amount: giveAmount },
    outcomes: [makeDrinkOutcome(drinkAmount), { who: "You", kind: "give", amount: giveAmount }]
  });

const makePenaltyCallCard = (id, name, penaltyCall) =>
  makePlainCard(id, name, {
    penaltyCall,
    setup: penaltyCall === "group"
      ? "Each player draws a card from the Penalty Deck."
      : "Draw a card from the Penalty Deck."
  });

const makePenaltyCard = (id, name, amount) => Object.freeze({
  id,
  type: "penalty",
  name,
  drink: { amount },
  outcomes: [makeDrinkOutcome(amount)]
});

export const truthOrPenalty = {
  name: "Truth or Penalty",
  setup: "Pick a target and ask: 'Truth or Penalty?'",
  outcomes: [
    { condition: "If the target chooses Penalty", who: "Target", text: "Draw a Penalty card" },
    { condition: "If the target refuses to answer", who: "Target", text: "Draw a Penalty card" }
  ]
};

export const miniKing = {
  name: "Mini King",
  setup: "Everyone pours a splash into one glass. You drink it."
};

export const gameData = {
  // Sosiaaliset ja Challenge-kortit
  socialCards: [
    {
      name: "Challenge",
      subcategories: [
        {
          name: "Dare",
          setup: "Pick a target and give them a dare.",
          outcomes: [
            { condition: "If the target skips the dare", who: "Target", kind: "drink", amount: 3 }
          ]
        },
        truthOrPenalty,
        {
          name: "Compliment",
          setup: "Everyone compliments you. Choose the worst compliment.",
          outcomes: [
            { who: "Player who gave the worst compliment", kind: "drink", amount: 3 }
          ]
        },
        {
          name: "Would You Rather",
          setup: "Ask a target a 'Would You Rather' question. Before they answer, everyone else guesses their pick.",
          outcomes: [
            { who: "Each wrong guesser", kind: "drink", amount: 1 }
          ]
        },
        {
          name: "Rock, Paper, Scissors",
          setup: "Play Rock, Paper, Scissors against another player.",
          outcomes: [
            { who: "Loser", kind: "drink", amount: 3 }
          ]
        },
        {
          name: "This or That",
          setup: "Pick two options and ask a target to choose immediately.",
          outcomes: [
            { condition: "If the target hesitates", who: "Target", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Most Likely To",
          setup: "Finish the sentence 'Most likely to...'. On 3, everyone points at a player.",
          outcomes: [
            { who: "Player with the most fingers pointed at them", kind: "drink", amount: 1 }
          ]
        },
        {
          name: "Staring Contest",
          setup: "Pick an opponent.",
          outcomes: [
            { who: "First to blink", kind: "shot" }
          ]
        },
        {
          name: "Hot Take",
          setup: "Share one hot take. The group votes.",
          outcomes: [
            { condition: "If the majority disagrees", who: "You", kind: "drink", amount: 2 },
            { condition: "Otherwise", who: "You", kind: "give", amount: 2 }
          ]
        },
        {
          name: "Riddle Me",
          setup: "Ask a riddle.",
          outcomes: [
            { condition: "If someone solves it", who: "First to solve it", kind: "give", amount: 2 },
            { condition: "If nobody solves it", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Guess the Number",
          setup: "Hold up 1–5 fingers behind your back. Everyone else guesses how many.",
          outcomes: [
            { condition: "If someone guesses the exact number", who: "Each exact guesser", kind: "give", amount: 2 },
            { condition: "If nobody guesses the exact number", who: "Each closest guesser", kind: "give", amount: 1 }
          ]
        },
        { name: "No Hands", setup: "Shot without using your hands." },
        { name: "Biggest Red Flag", setup: "Share one big red flag in relationships." },
        { name: "Biggest Green Flag", setup: "Share one big green flag in relationships." },
        {
          name: "Red Flag Redemption",
          setup: "Name one red flag you used to have but fixed.",
          outcomes: [
            { condition: "If you can't name one", who: "You", kind: "drink", amount: 2 }
          ]
        },
        { name: "Instant Ick", setup: "Name one tiny instant ick." },
        { name: "Five-Year Forecast", setup: "Predict where your life will be in five years." },
        { name: "Learned the Hard Way", setup: "Share one thing you learned the hard way." },
        { name: "Stupid Purchase", setup: "Share the dumbest thing you've spent money on." },
        { name: "Biggest Fear", setup: "Share your biggest fear." },
        { name: "Advice to Younger Self", setup: "Give one piece of advice to your younger self." },
        { name: "Self Roast", setup: "Roast yourself in one sentence." },
        { name: "Common Misconception", setup: "Share one thing most people get wrong about you." },
        { name: "Annoying Trait", setup: "Name one trait of yours that annoys other people." },
        { name: "Unreasonable Pet Peeve", setup: "Name one everyday thing you irrationally hate." },
        {
          name: "5-Second Flex",
          setup: "Name 3 things in a category.",
          duration: "5 seconds",
          tool: "timer",
          outcomes: [
            { condition: "If you name fewer than 3 in time", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Reverse Compliment",
          setup: "Compliment your left neighbor. They choose who drinks 2: you or themselves."
        },
        {
          name: "One Breath Story",
          setup: "Tell a short story in one breath.",
          outcomes: [
            { condition: "If you pause for air", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Instant Nickname",
          setup: "Give one player a nickname. The group votes on it.",
          outcomes: [
            { condition: "If the group votes the nickname weak", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Two-Line Pitch",
          setup: "Pitch yourself in exactly 2 sentences. The group votes on the pitch.",
          outcomes: [
            { condition: "If the majority says 'meh'", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Drinks Taken Guess",
          setup: "Guess how many drinks you have taken so far, then check Stats.",
          tool: "stats",
          outcomes: [
            { condition: "If your guess is exact", who: "You", kind: "give", amount: 3 },
            { condition: "If your guess is wrong", who: "You", kind: "drink", amount: 2 }
          ],
          leaderboardTopic: "player_drinks_taken"
        },
        {
          name: "Give Count Guess",
          setup: "Guess how many drinks you have given so far, then check Stats. Amounts are capped at 10.",
          tool: "stats",
          outcomes: [
            { condition: "If your guess is exact", who: "You", kind: "give", amount: "your guess" },
            { condition: "If your guess is wrong", who: "You", kind: "drink", amount: "your guess" }
          ],
          leaderboardTopic: "player_drinks_given"
        },
        {
          name: "First Thought",
          setup: "Your right neighbor says a random word. Instantly say the first thing it makes you think of.",
          outcomes: [
            { condition: "If you freeze", who: "You", kind: "drink", amount: 1 }
          ]
        },
        {
          name: "No Filter",
          setup: "Say out loud the first thing that comes to mind.",
          outcomes: [
            { condition: "If you hesitate", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Dating Resume",
          setup: "Pitch yourself as a date.",
          duration: "15 seconds",
          tool: "timer"
        },
        {
          name: "Real or Fake Opinion",
          setup: "State one opinion. Everyone guesses whether you truly mean it.",
          outcomes: [
            { who: "Each wrong guesser", kind: "drink", amount: 1 },
            { who: "You", kind: "drink", amount: "1 per correct guess" }
          ]
        },
        {
          name: "Unnecessary Skill",
          setup: "Share one useless skill.",
          outcomes: [
            { condition: "If the majority thinks it's actually useful", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Deal or Steal",
          setup: "Pick a target. You both secretly choose 'Deal' or 'Steal', then reveal at the same time.",
          outcomes: [
            { condition: "If you both choose Deal", who: "Both players", kind: "give", amount: 1 },
            { condition: "If only one of you chooses Steal", who: "Player who chose Steal", kind: "give", amount: 3 },
            { condition: "If you both choose Steal", who: "Both players", kind: "drink", amount: 2 }
          ]
        },
        { name: "Borrowed Talent", setup: "Pick a player and name one of their skills you would borrow." },
        {
          name: "Order for Me",
          setup: "Pick a target and name a bar or restaurant. Guess what the target would order there.",
          outcomes: [
            { condition: "If the target says you're right", who: "You", kind: "give", amount: 3 },
            { condition: "If the target says you're wrong", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Price Tag",
          setup: "Pick a target and name a weird task. Guess the lowest price they would do it for.",
          outcomes: [
            { condition: "If the target says your guess is close", who: "You", kind: "give", amount: 3 },
            { condition: "Otherwise", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Inside Knowledge",
          setup: [
            "Pick a target. Secretly decide one thing you think you know about them, like their go-to karaoke song.",
            "Every other player except the target guesses your answer out loud.",
            "Reveal your answer. The target says whether it's true."
          ],
          outcomes: [
            { condition: "If you're wrong about the target", who: "You", kind: "shot" },
            { condition: "If you're right and another player guessed the same", who: "You", kind: "drink", amount: 2 },
            { condition: "If you're right and nobody else guessed it", who: "You", kind: "give", amount: 2 }
          ]
        },
        { name: "Fresh Eyes", previousName: "First Impression: Tonight", setup: "Pick a target. Describe the first impression they would make on you if you met them tonight." },
        {
          name: "Perfect Duo",
          setup: "Pick a target and name an activity you and the target would be unusually good at together.",
          outcomes: [
            { condition: "If the target agrees", who: "Both players", kind: "give", amount: 2 },
            { condition: "If the target disagrees", who: "You", kind: "drink", amount: 2 }
          ]
        },
        { name: "Explain Yourself", setup: "Share a strange personal rule or habit. Pick a player to guess why you have it." },
        {
          name: "Business Partners",
          setup: "Pick a target and pitch a business you would start with them.",
          duration: "15 seconds",
          tool: "timer",
          outcomes: [
            { condition: "If the majority would invest", who: "Both players", kind: "give", amount: 2 },
            { condition: "Otherwise", who: "Both players", kind: "drink", amount: 1 }
          ]
        },
        {
          name: "Alternate Career",
          setup: "Give a target a surprising new career. The target explains why they would be great at it.",
          duration: "10 seconds",
          tool: "timer",
          outcomes: [
            { condition: "If the group is convinced", who: "Target", kind: "give", amount: 2 },
            { condition: "If the group is unconvinced", who: "Target", kind: "drink", amount: 2 }
          ]
        },
        { name: "Chain Reaction", setup: "Share a time you started something and left others to deal with the fallout." },
        {
          name: "Dating Bio",
          setup: "Write a 3-sentence dating bio for a target.",
          outcomes: [
            { condition: "If the target would use it", who: "You", kind: "give", amount: 2 },
            { condition: "If the target would not use it", who: "You", kind: "drink", amount: 2 }
          ]
        },
        { name: "Odd Habit", setup: "Share something you do that you suspect nobody else does." },
        { name: "Guilty Song", setup: "Share a song you are embarrassed to admit you love." },
        {
          name: "Still for Kids",
          setup: "Name something made for kids that you will never outgrow.",
          outcomes: [
            { who: "Each player who loves it too", kind: "drink", amount: 1 }
          ]
        },
        { name: "Petty Protest", setup: "Share a harmless act of petty protest from work, school, or everyday life." },
        {
          name: "Style Regret",
          setup: "Share an old style choice you’re glad you left behind.",
          outcomes: [
            { who: "Each player who wants it back", kind: "drink", amount: 1 }
          ]
        },
        { name: "Instant Skill", setup: "Name one skill you would instantly learn if you could." },
        { name: "Useless Expertise", setup: "Name a meaningless topic you could talk about for hours." },
        {
          name: "Discontinued Favorite",
          setup: "Name one discontinued product you would bring back.",
          outcomes: [
            { who: "Each player who remembers it", kind: "drink", amount: 1 },
            { condition: "If nobody remembers it", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Loophole",
          setup: "Share a loophole you have used or would use.",
          outcomes: [
            { who: "Each player who would use it too", kind: "drink", amount: 1 },
            { condition: "If nobody would use it", who: "You", kind: "drink", amount: 2 }
          ]
        },
        { name: "Body Snatcher", setup: "Pick a player and ask one question that proves they haven't been replaced by an impostor." },
        {
          name: "One-Day Trip",
          setup: "Name a place you have never visited and plan your first 24 hours there.",
          outcomes: [
            { who: "Each player who would join you", kind: "drink", amount: 1 },
            { condition: "If nobody would join you", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "One-Star Review",
          setup: "Pick a target. They choose a role: roommate, coworker or travel companion. Give them a one-star review in that role.",
          outcomes: [
            { condition: "If the target disagrees with your review", who: "You", kind: "drink", amount: 1 }
          ]
        },
        {
          name: "Character Build",
          setup: "Give a target an RPG class, a special ability and a weakness. The target rates the build.",
          outcomes: [
            { condition: "If the target rates it good", who: "You", kind: "give", amount: 2 },
            { condition: "If the target rates it bad", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Fake Sponsor",
          setup: "Pick a player and name the brand that should sponsor them. Explain why.",
          outcomes: [
            { condition: "If the player approves", who: "You", kind: "give", amount: 2 }
          ]
        },
        {
          name: "Useless Superpower",
          setup: "Give a player a superpower with a side effect.",
          outcomes: [
            { condition: "If the player accepts", who: "You", kind: "give", amount: 2 },
            { condition: "If the player declines", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Exact Ten",
          setup: "Another player starts the timer. With your eyes closed, say 'stop' when you think 10 seconds have passed.",
          duration: "10 seconds",
          tool: "timer",
          outcomes: [
            { condition: "If you're within 1 second", who: "You", kind: "give", amount: 2 },
            { condition: "If you're more than 1 second off", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Sound Detective",
          setup: "Close your eyes. Another player makes a sound with a nearby object. Guess the object.",
          outcomes: [
            { condition: "If you can't identify it", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Bluff Story",
          setup: "Tell a short story, true or invented. Everyone votes on whether it is true.",
          outcomes: [
            { who: "Each wrong voter", kind: "drink", amount: 2 },
            { who: "You", kind: "drink", amount: "2 per correct vote" }
          ]
        },
        {
          name: "Which Hand",
          setup: "Hide a small object in one hand. Pick a guesser to guess which hand it's in.",
          outcomes: [
            { condition: "If the guesser is right", who: "You", kind: "drink", amount: 3 },
            { condition: "If the guesser is wrong", who: "Guesser", kind: "drink", amount: 3 }
          ]
        },
        {
          name: "I Bet I Can",
          setup: "Claim you can do something. Everyone bets yes or no, then you try.",
          outcomes: [
            { who: "Each losing bettor", kind: "drink", amount: 5 }
          ]
        },
        {
          name: "Prophecy",
          setup: "Predict something that will happen in the game before your next turn.",
          duration: "Until your next turn",
          outcomes: [
            { condition: "If your prediction comes true in time", who: "You", kind: "give", amount: 5 },
            { condition: "If your prediction does not come true in time", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Mini Waterfall",
          setup: "Your right neighbor starts a waterfall and you join in.",
          outcomes: [
            { condition: "After your right neighbor stops", who: "You", text: "May stop drinking" }
          ]
        },
        {
          name: "Reverse Mini Waterfall",
          setup: "You and your right neighbor start drinking.",
          outcomes: [
            { condition: "Any time", who: "You", text: "May stop drinking" },
            { condition: "After you stop", who: "Right neighbor", text: "May stop drinking" }
          ]
        },
        {
          name: "Category Duel",
          setup: "Pick a player and a category. Take turns naming items.",
          outcomes: [
            { who: "Player who repeats, misses, or pauses too long", kind: "drink", amount: 3 }
          ]
        },
        {
          name: "Top Three",
          setup: "Name 3 things. Your right neighbor secretly ranks them. Guess their exact order.",
          outcomes: [
            { condition: "If you get the order right", who: "You", kind: "give", amount: 3 },
            { condition: "If you get it wrong", who: "You", kind: "drink", amount: 3 }
          ]
        },
        {
          name: "Freeze",
          setup: "At some point before your next turn, freeze in place.",
          duration: "Until your next turn",
          outcomes: [
            { condition: "If someone notices", who: "First to notice", kind: "give", amount: 3 },
            { condition: "If nobody notices before your next turn", text: "Nothing happens" }
          ]
        },
        {
          name: "Blind Artist",
          setup: "Draw something with your eyes closed.",
          outcomes: [
            { condition: "If someone recognizes it", who: "First to recognize it", kind: "give", amount: 2 },
            { condition: "If nobody recognizes it", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Neighbor Showdown",
          setup: "Your left and right neighbors play Rock, Paper, Scissors. Guess the winner.",
          outcomes: [
            { condition: "If your guess is right", who: "You", kind: "give", amount: 2 },
            { condition: "If your guess is wrong", who: "You", kind: "drink", amount: 2 },
            { who: "Losing neighbor", kind: "drink", amount: 1 }
          ]
        },
        {
          name: "Blind Touch",
          setup: "Close your eyes. The others put an object in your hands. Feel it and make one guess.",
          outcomes: [
            { condition: "If your guess is right", who: "You", kind: "give", amount: 2 },
            { condition: "If your guess is wrong", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Mystery Taste",
          setup: "Close your eyes. Another player gives you a drink or snack from the table to taste. Identify it.",
          outcomes: [
            { condition: "If you identify it", who: "You", kind: "give", amount: 2 },
            { condition: "If you get it wrong", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Number Clash",
          setup: "Pick an opponent. On 3, you both show 1–5 fingers. Drinks are capped at 6.",
          outcomes: [
            { condition: "If the sum is odd", who: "Opponent", kind: "drink", amount: "the sum" },
            { condition: "If the sum is even", who: "You", kind: "drink", amount: "the sum" }
          ]
        },

        {
          name: "Mind Meld",
          setup: [
            "Choose a partner. On 3, each of you says a random word.",
            "Count to 3 again and each say a word that links the last two words. Repeat until you say the same word, up to 3 tries."
          ],
          outcomes: [
            { condition: "If your words match", who: "Both players", kind: "give", amount: 2 },
            { condition: "If your words still differ after 3 tries", who: "Both players", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Bartender",
          setup: "Make a drink for another player. They taste it and rate it from 0 to 5 stars.",
          outcomes: [
            { who: "You", kind: "give", amount: "1 per star" }
          ]
        },
        {
          name: "Speed Portrait",
          setup: "Draw another player.",
          duration: "30 seconds, optional",
          tool: "timer",
          outcomes: [
            { condition: "If the player keeps the portrait", who: "You", kind: "give", amount: 4 },
            { condition: "If the player rejects the portrait", who: "You", kind: "drink", amount: 4 }
          ]
        },
        {
          name: "Mystery Price",
          setup: "Secretly write down a number from 1 to 6 and pick a target. Without seeing it, the target chooses the fixed amount or the hidden number.",
          outcomes: [
            { condition: "If the target chooses the fixed amount", who: "Target", kind: "drink", amount: 3 },
            { condition: "If the target chooses the hidden number", who: "Target", kind: "drink", amount: "the number you wrote down" }
          ]
        },
        {
          name: "Left or Right",
          setup: "Secretly split 7 drinks between your two hands. Pick a target. The target chooses a hand.",
          outcomes: [
            { who: "Target", kind: "drink", amount: "the amount in the chosen hand" },
            { who: "You", kind: "drink", amount: "the rest" }
          ]
        },
        {
          name: "Wrong Shoes",
          setup: "Imagine swapping lives with your left neighbor. Say which part of their daily life would be hardest for you. They decide whether you're right.",
          outcomes: [
            { condition: "If your left neighbor says you're right", who: "Left neighbor", kind: "drink", amount: 2 },
            { condition: "If your left neighbor says you're wrong", who: "Left neighbor", kind: "give", amount: 2 }
          ],
          minPlayers: 2
        },
        {
          name: "Elephant Memory",
          setup: "Name the first card drawn this game without checking Card History.",
          outcomes: [
            { condition: "If you're right", who: "You", kind: "give", amount: 8 },
            { condition: "If you're wrong", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Mutual Friend",
          setup: "Pick a partner and name someone you both know. Each of you secretly picks one word to describe them, then reveal.",
          outcomes: [
            { condition: "If your words match", who: "Both players", kind: "give", amount: 3 },
            { condition: "If your words differ", who: "Both players", kind: "drink", amount: 2 }
          ],
          minPlayers: 2
        },
        {
          name: "Two-Horse Race",
          setup: "Guess which two players have taken the most drinks, then check Stats.",
          tool: "stats",
          outcomes: [
            { condition: "If both guesses are right", who: "You", kind: "give", amount: 2 },
            { condition: "Otherwise", who: "You", kind: "drink", amount: 4 }
          ],
          leaderboardTopic: "drinks_taken_top_two",
          minPlayers: 2
        },
        {
          name: "Final Girl",
          setup: "Pick a target and describe a horror movie scene. They say what they would do, and the group votes on whether they survive.",
          outcomes: [
            { condition: "If the target survives", who: "You", kind: "drink", amount: 2 },
            { condition: "If the target dies", who: "Target", kind: "drink", amount: 2 }
          ],
          minPlayers: 2
        },
        {
          name: "Dare Back",
          setup: "Give a target a dare. The target can do it or dare you back.",
          outcomes: [
            { condition: "If the target dares you back", who: "You", text: "Do the dare or drink 4" },
            { condition: "If the target does neither", who: "Target", kind: "drink", amount: 3 }
          ],
          minPlayers: 2
        },
        {
          name: "Mild Toxic Trait",
          setup: "Share a mild \"toxic trait\" you have, like replying three days late.",
          outcomes: [
            { who: "Each player who shares it", kind: "drink", amount: 1 },
            { condition: "If nobody shares it", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Hard No",
          setup: "Name something you would never try, no matter what.",
          outcomes: [
            { who: "Each player who would try it", kind: "drink", amount: 1 }
          ]
        },
        {
          name: "Overrated Ritual",
          setup: "Name a tradition or trend you think is overrated.",
          outcomes: [
            { who: "Each player who disagrees", kind: "drink", amount: 1 }
          ]
        },
        {
          name: "Bad Habit Defender",
          setup: "Share a bad habit you refuse to break and defend it in one sentence.",
          outcomes: [
            { condition: "If the group is convinced", who: "You", kind: "give", amount: 2 },
            { condition: "If the group is unconvinced", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Make It Make Sense",
          previousName: "Explain Yourselves",
          setup: "Name something lots of people do that you don't understand.",
          outcomes: [
            { who: "Each player who does it", text: "Defend it or drink 2" }
          ]
        },
        {
          name: "Conspiracy Corner",
          setup: "Share a harmless conspiracy theory you half-believe.",
          outcomes: [
            { who: "Each player who kind of believes it", kind: "drink", amount: 1 },
            { condition: "If nobody else believes it", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Small Joys",
          setup: "Name a tiny thing that makes you irrationally happy.",
          outcomes: [
            { who: "Each player who shares it", kind: "drink", amount: 1 },
            { condition: "If nobody shares it", who: "You", kind: "drink", amount: 2 }
          ]
        },
        {
          name: "Tiny Crisis",
          setup: "Name a tiny thing that ruins your whole day.",
          outcomes: [
            { who: "Each player who relates", kind: "drink", amount: 1 },
            { condition: "If nobody relates", who: "You", kind: "drink", amount: 2 }
          ]
        },
      ]
    }
  ],

  // Normaalikortit
  normalDeck: [
    makePenaltyCallCard("penalty_draw_single", "Draw a Penalty Card", "single"),
    makePenaltyCallCard("penalty_draw_group", "Everybody takes a Penalty card", "group"),
    makeDrinkCard("drink_1", "Drink 1", 1),
    makeDrinkCard("drink_2", "Drink 2", 2),
    makeDrinkCard("drink_3", "Drink 3", 3),
    makeDrinkCard("drink_4", "Drink 4", 4),
    makeDrinkCard("drink_5", "Drink 5", 5),
    makeDrinkCard("drink_6", "Drink 6", 6),
    makeDrinkCard("shot", "Shot", "Shot"),
    makeDrinkCard("shotgun", "Shotgun", "Shotgun"),
    makeGiveCard("give_1", "Give 1", 1),
    makeGiveCard("give_2", "Give 2", 2),
    makeGiveCard("give_3", "Give 3", 3),
    makeMixCard("drink_2_give_1", "Drink 2, Give 1", 2, 1),
    makeMixCard("drink_3_give_2", "Drink 3, Give 2", 3, 2),
    makeMixCard("drink_1_give_1", "Drink 1, Give 1", 1, 1),
    makeDrinkCard("everyone_drink_1", "Everyone drinks 1", 1, "all"),
    makeDrinkCard("everyone_drink_2", "Everyone drinks 2", 2, "all"),
    makeDrinkCard("everyone_drink_3", "Everyone drinks 3", 3, "all"),
    makeDrinkCard("everyone_shot", "Everyone: Shot", "Shot", "all"),
    makeDrinkCard("everyone_shotgun", "Everyone: Shotgun", "Shotgun", "all"),
    makeDrinkCard("everyone_shot_shotgun", "Everyone: Shot + Shotgun", "Shot+Shotgun", "all"),
  ],

  crowdChallenge: {
    name: "Crowd Challenge",
    subcategories: [
      {
        name: "The Bill",
        setup: "The table owes 8 drinks. Everyone secretly picks 0–4, then shows it with their fingers at the same time.",
        outcomes: [
          { condition: "If the total is at least 8", who: "Everyone", kind: "drink", amount: "their own number" },
          { condition: "If the total is below 8", who: "Each player with the lowest number", kind: "drink", amount: 4 }
        ]
      },
      {
        name: "Trickle Down",
        setup: "Pick the first recipient, then pass the drinks along the chain. Nobody can be picked twice.",
        outcomes: [
          { who: "You", kind: "give", text: "Give 3 to the first recipient" },
          { who: "First recipient", kind: "give", text: "Give 2 to someone else" },
          { who: "Second recipient", kind: "give", text: "Give 1" }
        ],
        minPlayers: 3
      },
      {
        name: "Waterfall",
        setup: "Everyone starts drinking, starting with you. You may stop any time. Everyone else may stop only after the player on their right stops."
      },
      {
        name: "Trivia Master",
        setup: "Ask a trivia question.",
        outcomes: [
          { who: "Each player who answers wrong", kind: "drink", amount: 1 },
          { who: "First to answer right", kind: "give", amount: 3 }
        ]
      },
      {
        name: "Group RPS",
        setup: "Play Rock, Paper, Scissors as a group. Players with the losing sign drop out until one winner remains. Replay rounds with no clear loser.",
        outcomes: [
          { who: "Winner", kind: "give", amount: "1 per player" }
        ]
      },
      {
        name: "Categories",
        setup: "Pick a category and go clockwise naming items.",
        outcomes: [
          { who: "Player who repeats, pauses, or misses", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "Pick a Side",
        previousName: "This or That?",
        setup: "Name two options. Everyone picks a side at the same time.",
        outcomes: [
          { who: "Each player in the minority", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "Overrated / Underrated",
        setup: "Name a thing, not a person. Everyone votes overrated or underrated.",
        outcomes: [
          { who: "Each player in the minority", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "Color Call",
        setup: "Call out a color.",
        outcomes: [
          { who: "Each player not wearing that color", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "Fast Color Call",
        setup: "Call out a color or material. Everyone races to touch something that matches.",
        outcomes: [
          { who: "Last to touch one", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "Reverse Waterfall",
        setup: "Everyone starts drinking.",
        outcomes: [
          { condition: "Any time", who: "You", text: "May stop drinking" },
          { condition: "After you stop", who: "Right neighbor", text: "May stop, and so on around the table" }
        ]
      },
      {
        name: "Last Letter Chain",
        setup: "Pick a category and go clockwise. Each item must start with the last letter of the previous item.",
        outcomes: [
          { who: "Player who repeats or misses", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "Lowest Fingers",
        setup: "Everyone secretly picks 0–5 fingers and reveals at the same time.",
        outcomes: [
          { condition: "If one player has the lowest number", who: "That player", kind: "drink", amount: 2 },
          { condition: "If several players share the lowest number", who: "Each of them", kind: "drink", amount: 3 }
        ]
      },
      {
        name: "Glance & Sip",
        setup: "On 3, everyone looks at a player of their choice.",
        outcomes: [
          { who: "Each player with the most looks", kind: "drink", amount: 3 }
        ]
      },
      { name: "Show Most Recent Picture", setup: "Everyone shows the latest photo on their phone." },
      {
        name: "Race to the Bottom",
        setup: "Everyone races to finish their drink.",
        outcomes: [
          { who: "Last to finish", kind: "shot" }
        ]
      },
      {
        name: "Hands Up",
        setup: "Raise your hand. Everyone else races to do the same.",
        outcomes: [
          { who: "Last to raise a hand", kind: "drink", amount: "1 per player" }
        ]
      },
      { name: "Group Selfie", setup: "Take a group selfie." },
      {
        name: "Fast Hands",
        setup: "Everyone races to drink from their glass.",
        outcomes: [
          { who: "First to drink", kind: "give", text: "Give 4 to other players" }
        ]
      },
      {
        name: "Matching Drink Check",
        setup: "Everyone compares their drink with yours.",
        outcomes: [
          { who: "Each player with the same drink", kind: "drink", amount: 1 },
          { condition: "If nobody has the same drink", who: "You", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "Name Length Ladder",
        setup: "Compare the length of everyone's first names.",
        outcomes: [
          { who: "Player with the longest first name", kind: "drink", amount: 3 },
          { who: "Player with the shortest first name", kind: "give", amount: 1 }
        ]
      },
      {
        name: "Birthday Roulette",
        setup: "Compare everyone's birthdays.",
        outcomes: [
          { who: "Player with the next birthday", kind: "give", amount: 2 },
          { who: "Player whose birthday is furthest away", kind: "drink", amount: 2 }
        ]
      },
      { name: "Latest Google Search", setup: "Everyone shows their most recent Google search." },
      {
        name: "Five-Word Movie Pitch",
        setup: "Describe a movie in exactly 5 words.",
        outcomes: [
          { condition: "If someone guesses it", who: "First to guess it", kind: "give", amount: 4 },
          { condition: "If nobody guesses it", who: "You", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "Drinking Pot",
        previousName: "Drinking Pot (d20)",
        setup: "Everyone puts 1–6 drinks in the pot and rolls a d20. Players tied for lowest reroll until one loser remains.",
        outcomes: [
          { who: "Lowest roller", kind: "drink", amount: "the pot" }
        ],
        tool: "dice",
        maxPlayers: 6
      },
      {
        name: "Share a Secret",
        setup: "Everyone shares one secret.",
        outcomes: [
          { condition: "If the group votes a secret lame", who: "Player who shared it", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "On Your Feet!",
        setup: "On 3, everyone stands up.",
        outcomes: [
          { who: "Last to stand up", kind: "drink", amount: 1 }
        ]
      },
      { name: "Hear Me Out", setup: "Everyone reveals their 'hear me out' crush." },
      {
        name: "Two Truths and a Lie",
        setup: "Say two truths and one lie. Everyone guesses the lie.",
        outcomes: [
          { who: "Each correct guesser", kind: "give", amount: 1 }
        ]
      },
      {
        name: "Unpopular Opinion",
        setup: "Share one unpopular opinion.",
        outcomes: [
          { condition: "If nobody agrees", who: "You", kind: "drink", amount: 1 },
          { condition: "If everyone agrees", who: "You", kind: "drink", amount: 3 }
        ]
      },
      {
        name: "Silent Agreement",
        setup: "State an opinion. No discussion allowed.",
        outcomes: [
          { who: "Each player who agrees", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "Never Have I Ever",
        setup: "Say 'Never have I ever...' and finish it.",
        outcomes: [
          { who: "Each player who has done it, you included", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "First Impression",
        setup: "Everyone describes their first impression of you in one word. The group picks the most accurate.",
        outcomes: [
          { who: "Player with the most accurate word", kind: "give", amount: 3 }
        ]
      },
      {
        name: "Most Drinks Guess",
        setup: "Everyone guesses who has taken the most drinks. Check Stats.",
        tool: "stats",
        outcomes: [
          { who: "Each correct guesser", kind: "give", text: "May give 1" }
        ],
        leaderboardTopic: "drinks_taken_max"
      },
      { name: "Cringe Archive", setup: "Everyone shares one cringe moment." },
      {
        name: "Roast Circle",
        setup: "Everyone roasts themselves in one sentence. You pick the weakest roast.",
        outcomes: [
          { who: "Player with the weakest roast", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "Room Alias",
        setup: "Describe an object in the room without saying its name.",
        outcomes: [
          { who: "First to guess it", kind: "give", amount: 2 }
        ]
      },
      {
        name: "Instant Opinion",
        setup: "Name a topic. Everyone instantly gives a one-word opinion.",
        outcomes: [
          { who: "Each player who stays silent", kind: "drink", amount: 3 }
        ]
      },
      {
        name: "One's Gotta Go",
        setup: "Name 3 things from one category. On 3, everyone points at the one they would remove.",
        outcomes: [
          { who: "Each player in the minority", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "Bet the Number",
        setup: "Ask a question with a number as the answer. Everyone guesses once. If everyone goes over, nobody gives.",
        outcomes: [
          { who: "Player closest without going over", kind: "give", amount: 3 },
          { who: "Each player who goes over", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "Guess My Score",
        setup: "Name something and secretly rate it from 1 to 10. Everyone guesses the rating.",
        outcomes: [
          { who: "Each exact guesser", kind: "give", amount: 3 },
          { who: "Each guesser farthest from your rating", kind: "drink", amount: 2 }
        ],
        minPlayers: 2
      },
      {
        name: "Spot the Difference",
        setup: [
          "Pick a guesser. They close their eyes while you change one thing on the table.",
          "The guesser opens their eyes and gets one guess at what changed."
        ],
        outcomes: [
          { condition: "If the guesser is right", who: "Guesser", kind: "give", amount: 2 },
          { condition: "If the guesser is wrong", who: "Guesser", kind: "drink", amount: 2 }
        ],
        minPlayers: 2
      },
      {
        name: "Rhyme Crime",
        setup: "Say a word. Going clockwise, everyone says a word that rhymes with it.",
        outcomes: [
          { who: "Player who repeats, misses, or hesitates", kind: "drink", amount: 3 }
        ],
        minPlayers: 2
      },
      {
        name: "Chaos Referendum",
        setup: "Vote as a group for Drink or Penalty, then select the result.",
        outcomes: [
          { condition: "If Drink wins", who: "Everyone", kind: "drink", amount: 5, choice: true },
          { condition: "If Penalty wins", who: "Everyone", text: "Draw a Penalty card", choice: true }
        ],
        action: ACTION_CODES.CHAOS_REFERENDUM_GROUP
      },
      {
        name: "Song Association",
        setup: "Say a word.",
        outcomes: [
          { who: "First to sing a lyric with the word", kind: "give", amount: 3 }
        ]
      },
      {
        name: "Flirting Style",
        setup: "Everyone describes their flirting style in 3 words. The group picks the cringiest answer.",
        outcomes: [
          { who: "Player with the cringiest answer", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "Cancel Confession",
        setup: "Everyone shares one reason they could get cancelled. The group votes for the most believable confession.",
        outcomes: [
          { who: "Player with the most believable confession", kind: "give", amount: 2 }
        ]
      },
      {
        name: "Majority Rules",
        setup: "Ask a yes/no question. Everyone votes.",
        outcomes: [
          { who: "Each player in the minority", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "Silent Lineup",
        setup: "Line up by birth month without speaking.",
        outcomes: [
          { condition: "If the group breaks the silence", who: "Everyone", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "Lightning Category",
        setup: "Pick a category. Go around the table as fast as you can.",
        outcomes: [
          { who: "Player who blanks, repeats, or pauses too long", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "Common Ground",
        setup: "Everyone quickly says one thing they did this week.",
        outcomes: [
          { who: "Each player whose answer matches another's", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "Tempo Tap",
        setup: "Tap a rhythm on the table. Everyone joins in.",
        outcomes: [
          { who: "First to break the rhythm", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "Stats Bounty",
        setup: "Everyone points at who they think has given the most drinks. Check Stats.",
        tool: "stats",
        outcomes: [
          { who: "Each wrong guesser", kind: "drink", amount: 1 }
        ],
        leaderboardTopic: "drinks_given_max"
      },
      {
        name: "Moral Dilemma",
        setup: "Create a harmless moral dilemma with two choices. Everyone chooses at the same time.",
        outcomes: [
          { who: "Each player in the minority", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "Get Away With It",
        setup: "Everyone names something you get away with that they never could. Choose the most accurate answer.",
        outcomes: [
          { who: "Player with the most accurate answer", kind: "give", amount: 2 }
        ]
      },
      { name: "Underrated Trait", setup: "Everyone names one thing they appreciate about you that others might overlook." },
      { name: "Dream Headline", setup: "Everyone invents a news alert that would make the player on their left extremely happy." },
      {
        name: "Dating Warning",
        setup: "Everyone gives one warning to someone considering dating you. Choose the most accurate answer.",
        outcomes: [
          { who: "Player with the most accurate answer", kind: "give", amount: 2 }
        ]
      },
      {
        name: "Bad Influence",
        setup: "Everyone names one habit, phrase, or interest they picked up from you. Choose the most accurate answer.",
        outcomes: [
          { who: "Player with the most accurate answer", kind: "give", amount: 2 }
        ]
      },
      { name: "Mystery Trait", setup: "Everyone names one thing about you they will never understand." },
      {
        name: "Different Taste",
        setup: "Everyone names something they love but expect you to hate.",
        outcomes: [
          { condition: "If you like someone's pick", who: "That player", kind: "drink", amount: 1 }
        ]
      },
      { name: "Fake Awards", setup: "Everyone gives the player on their left an award for something they did tonight." },
      {
        name: "Finger Gun",
        setup: "On 3, everyone points at someone and shouts 'Bang!'.",
        outcomes: [
          { who: "Player the fastest shooter points at", kind: "drink", amount: 3 }
        ]
      },
      {
        name: "Count to Twenty",
        setup: "Count to 20 together, one voice at a time, in no set order. Up to 3 attempts.",
        outcomes: [
          { condition: "If two or more speak at once", who: "Each of them", kind: "drink", amount: 3 }
        ]
      },
      {
        name: "Floor Is Lava",
        setup: "Everyone races to get both feet off the floor.",
        outcomes: [
          { who: "Last to lift both feet", kind: "drink", amount: 4 }
        ]
      },
      {
        name: "Sacrifice",
        setup: "As a group, agree on one player to sacrifice.",
        duration: "10 seconds",
        tool: "timer",
        outcomes: [
          { condition: "If the group agrees", who: "Chosen player", kind: "drink", amount: 6 },
          { condition: "If the group can't agree within 10 seconds", who: "Everyone", kind: "drink", amount: 3 }
        ]
      },
      {
        name: "Highest Alone",
        setup: "On 3, everyone shows 1–5 fingers.",
        outcomes: [
          { who: "Each player whose number someone else also showed", kind: "drink", amount: 2 },
          { who: "Player with the highest number nobody else showed", kind: "give", amount: "that number" }
        ]
      },
      {
        name: "Spin the Bottle",
        setup: "Spin a bottle.",
        outcomes: [
          { who: "Player the bottle points at", kind: "drink", amount: "1 per player in the circle" }
        ],
        minPlayers: 2
      },
      {
        name: "Trust Fall",
        setup: "Everyone secretly chooses Trust or Betray, then reveals at the same time.",
        outcomes: [
          { condition: "If everyone chooses Trust", who: "Everyone", kind: "drink", amount: 1 },
          { condition: "If exactly one player chooses Betray", who: "That player", kind: "give", amount: 6 },
          { condition: "If two or more players choose Betray", who: "Each betrayer", kind: "drink", amount: 6 }
        ],
        minPlayers: 2
      },
      {
        name: "Coin Royale",
        setup: [
          "Everyone calls heads or tails, then you flip a coin.",
          "Keep flipping with the remaining players until only one is left. If everyone guesses wrong, flip again with the same players."
        ],
        tool: "coin-flip",
        outcomes: [
          { who: "Each wrong guesser", kind: "drink", text: "Drink 1 and sit out" },
          { who: "Last player left", kind: "give", amount: 4 }
        ],
        minPlayers: 2
      },
      {
        name: "Drawing Straws",
        setup: "On 3, everyone points at who should get an extra turn. Select the player with the most votes. Normal turn order then continues.",
        outcomes: [
          { who: "Player with the most votes", text: "Take an extra turn now" }
        ],
        minPlayers: 2,
        action: ACTION_CODES.DRAWING_STRAWS
      },
      {
        name: "Wheel Party",
        setup: "Everyone spins the wheel once and follows their own result.",
        tool: "spin-wheel",
        maxPlayers: 8
      },
      {
        name: "Mob Rule",
        setup: "Everyone votes on whether you drink or give. Select the majority result. On a tie, select Drink.",
        outcomes: [
          { condition: "If Drink wins", who: "You", kind: "drink", amount: 4 },
          { condition: "If Give wins", who: "You", kind: "give", amount: 4 },
          { condition: "If the vote is tied", who: "You", kind: "drink", amount: 2 }
        ],
        minPlayers: 2,
        action: ACTION_CODES.MOB_RULE
      },
      {
        name: "Birth Order",
        outcomes: [
          { who: "Each only child", kind: "drink", amount: 2 },
          { who: "Each oldest sibling", kind: "give", amount: 2 },
          { who: "Each youngest sibling", kind: "drink", amount: 2 },
          { who: "Each middle child", text: "Safe" }
        ]
      },
      {
        name: "Weekly Lowlights",
        setup: "Everyone shares the worst moment of their week. The group picks the winner.",
        outcomes: [
          { who: "Player with the worst moment", kind: "give", amount: 3 }
        ],
        minPlayers: 2
      },
      {
        name: "Who's Who",
        setup: "Describe a player in 3 words without naming them. On 3, everyone else points at who they think it is.",
        outcomes: [
          { who: "Each player who guesses right", kind: "give", amount: 2 },
          { who: "Each player who guesses wrong", kind: "drink", amount: 1 },
          { condition: "If nobody guesses right", who: "You", kind: "drink", amount: 3 }
        ],
        minPlayers: 2
      },
      {
        name: "Survival Clock",
        setup: "Name something to go without, like your phone or coffee. Everyone says how long they’d last. The longest time must explain how.",
        outcomes: [
          { who: "Player with the shortest time", kind: "drink", amount: 2 },
          { condition: "If the others don’t buy it", who: "Player with the longest time", kind: "drink", amount: 3 }
        ],
        minPlayers: 2
      },
      {
        name: "New Law",
        setup: "Propose a new law, serious or ridiculous. Everyone votes for or against at the same time.",
        outcomes: [
          { condition: "If the law passes", who: "You", kind: "give", amount: 3 },
          { condition: "If the law fails", who: "You", kind: "drink", amount: 3 }
        ],
        minPlayers: 2
      },
      {
        name: "Deal Breaker",
        setup: "Describe a perfect partner, job or apartment with one fatal flaw. On 3, everyone votes \"deal\" or \"no deal\".",
        outcomes: [
          { who: "Each player in the minority", kind: "drink", amount: 2 }
        ],
        minPlayers: 2
      },
      {
        name: "Ladder",
        previousName: "Ladder (2 Turns)",
        setup: "Take turns clockwise, starting with you. Any player may choose Shot instead on their own turn. A Shot resets the count to 1.",
        duration: "2 turns per player",
        outcomes: [
          { condition: "When you start the ladder", who: "You", kind: "drink", amount: 1 },
          { condition: "When the ladder continues", who: "Next player", kind: "drink", amount: "1 more than the previous player" },
          { condition: "If someone chooses Shot", who: "That player", kind: "shot" }
        ],
        minPlayers: 2
      },
      {
        name: "Countdown",
        setup: "Start at 15. Going clockwise, each player lowers the number by 1, 2 or 3.",
        outcomes: [
          { condition: "When someone lowers the number", who: "That player", kind: "drink", amount: "the amount they took off" },
          { condition: "If someone hits 0", who: "That player", kind: "shot" }
        ],
        minPlayers: 2
      },
      {
        name: "Bomb",
        setup: "Secretly pick a number from 1 to 30. Going clockwise, players guess a number and you answer \"higher\" or \"lower\".",
        outcomes: [
          { condition: "If someone names your number", who: "That player", kind: "drink", amount: 5 }
        ],
        minPlayers: 2
      },
      {
        name: "Hit Me Baby One More Time",
        setup: "Going clockwise from you, each player rolls a d12 as many times as they like and adds up their rolls.",
        tool: "dice",
        outcomes: [
          { who: "Each player who goes over 21", kind: "drink", text: "Drink 4 and drop out" },
          { who: "Each player with the highest total of 21 or less", kind: "give", amount: 5 }
        ],
        minPlayers: 2,
        maxPlayers: 5
      },
      {
        name: "Mulligan",
        setup: [
          "Everyone rolls a d12.",
          "Going clockwise from you, each player may reroll as many times as they want. Only their last roll counts."
        ],
        tool: "dice",
        outcomes: [
          { who: "Each player who rerolls", kind: "drink", amount: "1 per reroll" },
          { who: "Player with the lowest final roll", kind: "drink", amount: 4 }
        ],
        minPlayers: 2,
        maxPlayers: 6
      },
      {
        name: "Weird Flex",
        setup: "Name something weird you do. On 3, everyone shows thumbs up if they do it too.",
        outcomes: [
          { condition: "If nobody does it too", who: "You", kind: "drink", amount: 3 },
          { condition: "If everyone does it too", who: "You", kind: "give", amount: 3 }
        ],
        minPlayers: 2
      },

    ]
  },

  special: {
    name: "Special Card",
    subcategories: [
      {
        name: "Inflation",
        previousName: "Inflation (4 Turns)",
        duration: 4,
        outcomes: [
          { condition: "Whenever anyone drinks or gives", who: "That player", text: "Add 1 to the amount" }
        ],
        effect: { type: EFFECT_TYPES.INFLATION, turns: 4, global: true }
      },
      {
        name: "Hitman",
        setup: "Secretly write down a target. Before your next turn, get another player to make them drink.",
        duration: "Until your next turn",
        outcomes: [
          { condition: "If someone else makes the target drink in time", who: "You", kind: "give", amount: 4 },
          { condition: "Otherwise", who: "You", kind: "drink", amount: 4 }
        ]
      },
      {
        name: "Four or Fate",
        setup: "Choose Drink 4 or roll a d8.",
        tool: "dice",
        outcomes: [
          { condition: "If you choose the fixed amount", who: "You", kind: "drink", amount: 4 },
          { condition: "If you choose the roll", who: "You", kind: "drink", amount: "the result" }
        ]
      },
      {
        name: "Feeling Lucky?",
        setup: "Roll a d12 as many times as you want and add up the rolls.",
        tool: "dice",
        outcomes: [
          { condition: "If you stop at 18–21", who: "You", kind: "give", amount: 4 },
          { condition: "If you end below 18 or above 21", who: "You", kind: "drink", amount: 4 }
        ]
      },
      {
        name: "Safe or Spicy",
        setup: "Choose Give 3 or flip a coin.",
        tool: "coin-flip",
        outcomes: [
          { condition: "If you choose the fixed amount", who: "You", kind: "give", amount: 3 },
          { condition: "If the coin lands heads", who: "You", kind: "give", amount: 6 },
          { condition: "If the coin lands tails", who: "You", kind: "drink", amount: 6 }
        ]
      },
      {
        name: "Pressure Cooker",
        previousName: "Pressure Cooker (7 Turns)",
        setup: "The pot starts at 1 and grows by 1 every turn. On their turn, any player may open it and flip a coin.",
        duration: 7,
        tool: "coin-flip",
        outcomes: [
          { condition: "If the opener flips heads", who: "Opener", kind: "give", amount: "the pot" },
          { condition: "If the opener flips tails", who: "Opener", kind: "drink", amount: "the pot" },
          { condition: "If nobody opens the pot in 7 turns", who: "Player on the last turn", kind: "drink", amount: "the pot" }
        ],
        effect: { type: EFFECT_TYPES.PRESSURE_COOKER, turns: 7, global: true }
      },
      {
        name: "Second Opinion",
        setup: "Spin the wheel.",
        tool: "spin-wheel",
        outcomes: [
          { condition: "If you keep the first spin", who: "You", text: "Take the first result" },
          { condition: "If you choose a second spin", who: "You", kind: "drink", text: "Drink 3, spin again, and keep the new result" }
        ]
      },
      {
        name: "Wheel Veto",
        setup: "Spin the wheel. One player may veto the result.",
        tool: "spin-wheel",
        outcomes: [
          { condition: "If someone vetoes the result", who: "Player who vetoed", text: "Spin again and perform the new result" },
          { condition: "If nobody vetoes the result", who: "You", text: "Perform the original result" }
        ],
        minPlayers: 2
      },
      {
        name: "Witching Hour",
        outcomes: [
          { condition: "If it's after midnight", who: "Everyone", kind: "drink", amount: 3 },
          { condition: "Otherwise", who: "You", kind: "give", amount: 3 }
        ]
      },
      {
        name: "Skip the Line",
        setup: "The next player skips their turn and gives 16 as compensation.",
        outcomes: [
          { who: "Skipped player", kind: "give", amount: 16 }
        ],
        action: ACTION_CODES.SKIP_THE_LINE
      },
      {
        name: "Card Swap",
        setup: "Pick another player. Two hands of cards are dealt: choose one, and the other goes to that player.",
        outcomes: [
          { who: "You", text: "Draw your chosen hand on your next turn" },
          { who: "Chosen player", text: "Draw the other hand on their next turn" }
        ],
        action: ACTION_CODES.CARD_SWAP
      },
      {
        name: "Snake Eyes",
        setup: "Roll 2 d6.",
        tool: "dice",
        outcomes: [
          { condition: "If you roll two 1s", who: "Everyone else", kind: "drink", amount: 6 },
          { condition: "If you roll any other double", who: "You", kind: "give", amount: 6 },
          { condition: "If you roll no double", who: "You", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "Pocket Tax",
        outcomes: [
          { who: "Each player", kind: "drink", amount: "1 per item they hold" }
        ],
        action: ACTION_CODES.POCKET_TAX,
        itemRelated: true
      },
      {
        name: "Odds Drink",
        setup: "Roll a d10.",
        tool: "dice",
        outcomes: [
          { condition: "If the result is odd", who: "You", kind: "drink", amount: "the result" },
          { condition: "If the result is even", who: "You", kind: "give", amount: "the result" }
        ]
      },
      {
        name: "Even Drink",
        setup: "Roll a d10.",
        tool: "dice",
        outcomes: [
          { condition: "If the result is even", who: "You", kind: "drink", amount: "the result" },
          { condition: "If the result is odd", who: "You", kind: "give", amount: "the result" }
        ]
      },
      miniKing,
      {
        name: "Everybody Drink",
        setup: "Clink glasses.",
        outcomes: [
          { who: "Everyone", kind: "drink", amount: 1 }
        ],
        action: ACTION_CODES.EVERYBODY_DRINK_CLINK
      },
      {
        name: "Double Social",
        outcomes: [
          { who: "Everyone", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "Youngest Drinks",
        outcomes: [
          { who: "Youngest player", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "Respect Your Elders",
        outcomes: [
          { who: "Oldest player", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "Shield Check",
        outcomes: [
          { condition: "If you hold at least one item", who: "You", kind: "give", amount: 2 },
          { condition: "If you hold no items", who: "You", kind: "drink", amount: 2 }
        ],
        itemRelated: true
      },
      {
        name: "Crowd Tax",
        outcomes: [
          { condition: "If there are 6 or more players", who: "Everyone", kind: "drink", amount: 2 },
          { condition: "If there are fewer than 6 players", who: "Everyone", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "Third Person",
        previousName: "Third Person (4 Turns)",
        setup: "Choose a target. The target must refer to themselves in the third person.",
        duration: 4,
        outcomes: [
          { condition: "If the target slips out of third person", who: "Target", kind: "drink", amount: 3 }
        ],
        effect: { type: EFFECT_TYPES.THIRD_PERSON, turns: 4, needsTarget: true }
      },
      {
        name: "Library Rules",
        previousName: "Library Rules (4 Turns)",
        setup: "Choose a target. The target may only whisper.",
        duration: 4,
        outcomes: [
          { condition: "If the target speaks in a normal voice", who: "Target", kind: "drink", amount: 3 }
        ],
        effect: { type: EFFECT_TYPES.WHISPER_MODE, turns: 4, needsTarget: true }
      },
      {
        name: "Pointless",
        previousName: "Pointless (6 Turns)",
        setup: "Nobody may point at anything or anyone.",
        duration: 6,
        outcomes: [
          { condition: "If someone points", who: "That player", kind: "drink", amount: 6 }
        ],
        effect: { type: EFFECT_TYPES.NO_POINTING, turns: 6 }
      },
      {
        name: "One-Word Answers",
        previousName: "One-Word Answers (4 Turns)",
        setup: "Choose a target. The target may answer questions using only one word.",
        duration: 4,
        outcomes: [
          { condition: "If the target breaks the one-word rule", who: "Target", kind: "drink", amount: 4 }
        ],
        effect: { type: EFFECT_TYPES.ONE_WORD_ANSWERS, turns: 4, needsTarget: true }
      },
      {
        name: "Royal We",
        previousName: "Royal We (4 Turns)",
        setup: "Choose a target. The target must refer to themselves as 'we'.",
        duration: 4,
        outcomes: [
          { condition: "If the target slips", who: "Target", kind: "drink", amount: 3 }
        ],
        effect: { type: EFFECT_TYPES.ROYAL_WE, turns: 4, needsTarget: true }
      },
      {
        name: "Eye Contact Rule",
        previousName: "Eye Contact Rule (6 Turns)",
        setup: "Anyone giving drinks must keep eye contact with the recipient while they drink.",
        duration: 6,
        outcomes: [
          { condition: "If the giver breaks eye contact", who: "Giver", kind: "drink", amount: 4 }
        ],
        effect: { type: EFFECT_TYPES.EYE_CONTACT_RULE, turns: 6 }
      },
      {
        name: "Poetic Justice",
        previousName: "Poetic Justice (3 Turns)",
        setup: "Choose a target. Everything the target says must rhyme.",
        duration: 3,
        outcomes: [
          { condition: "If the target says something that doesn't rhyme", who: "Target", kind: "drink", amount: 2 }
        ],
        effect: { type: EFFECT_TYPES.POETIC_JUSTICE, turns: 3, needsTarget: true }
      },
      {
        name: "Toast of the Town",
        previousName: "Toast of the Town (5 Turns)",
        setup: "Anyone giving drinks must first make a one-sentence toast.",
        duration: 5,
        outcomes: [
          { condition: "If the giver skips the toast", who: "Giver", kind: "drink", amount: 2 }
        ],
        effect: { type: EFFECT_TYPES.TOAST_OF_THE_TOWN, turns: 5 }
      },
      {
        name: "Invisible Microphone",
        previousName: "Invisible Microphone (4 Turns)",
        setup: "Choose a target. The target must hold an imaginary microphone whenever they speak.",
        duration: 4,
        outcomes: [
          { condition: "If the target speaks without the microphone", who: "Target", kind: "drink", amount: 3 }
        ],
        effect: { type: EFFECT_TYPES.INVISIBLE_MICROPHONE, turns: 4, needsTarget: true }
      },
      {
        name: "Slow Motion",
        previousName: "Slow Motion (4 Turns)",
        setup: "Choose a target. The target must move and speak entirely in slow motion.",
        duration: 4,
        outcomes: [
          { condition: "If the target breaks character", who: "Target", kind: "drink", amount: 3 }
        ],
        effect: { type: EFFECT_TYPES.SLOW_MOTION, turns: 4, needsTarget: true }
      },
      {
        name: "Pinky Rule",
        previousName: "Pinky Rule (6 Turns)",
        setup: "Everyone raises their pinky while drinking.",
        duration: 6,
        outcomes: [
          { condition: "If someone forgets their pinky", who: "That player", kind: "drink", amount: 2 }
        ],
        effect: { type: EFFECT_TYPES.PINKY_RULE, turns: 6 }
      },
      {
        name: "Maybe Mode",
        previousName: "Maybe Mode (5 Turns)",
        setup: "Nobody may say 'yes' or 'no'.",
        duration: 5,
        outcomes: [
          { condition: "If someone says 'yes' or 'no'", who: "That player", kind: "drink", amount: 1 }
        ],
        effect: { type: EFFECT_TYPES.NO_YES_NO, turns: 5 }
      },
      {
        name: "Secret Rule",
        previousName: "Secret Rule (5 Turns)",
        setup: "Invent a hidden rule, write it down and enforce it.",
        duration: 5,
        outcomes: [
          { condition: "If someone breaks the rule", who: "That player", kind: "drink", amount: 1 },
          { condition: "If someone guesses the rule", who: "That player", kind: "give", text: "Give 3 and end the rule" }
        ],
        effect: { type: EFFECT_TYPES.SECRET_RULE, turns: 5 }
      },
      {
        name: "Wheel Gamble",
        setup: "Spin the wheel. Keep the result or spin again, but the second result is final.",
        tool: "spin-wheel",
        outcomes: [
          { condition: "If you accept the first spin", who: "You", text: "Perform the first result" },
          { condition: "If you spin again", who: "You", text: "Perform double the second result" }
        ]
      },
      {
        name: "Wheel Dealer",
        setup: "Spin the wheel twice and give each result to a different player. One of them can be you.",
        tool: "spin-wheel"
      },
      {
        name: "Wheel Mirror",
        setup: "Pick a target and spin the wheel.",
        tool: "spin-wheel",
        outcomes: [
          { who: "You and the target", text: "Perform the same result" }
        ]
      },
      {
        name: "Wheel Choice",
        setup: "Spin the wheel twice. Choose which result you take.",
        tool: "spin-wheel",
        outcomes: [
          { who: "You", text: "Perform the chosen result" },
          { who: "Left neighbor", text: "Perform the other result" }
        ]
      },
      {
        name: "Hush Money",
        setup: "Spin the wheel. Another player may volunteer to cancel your result.",
        tool: "spin-wheel",
        outcomes: [
          { condition: "If someone volunteers", who: "Volunteer", kind: "drink", text: "Drink 2 to cancel the result" },
          { condition: "If nobody volunteers", who: "You", text: "Perform the result" }
        ]
      },
      {
        name: "Click or Treat",
        setup: "Pull the trigger once in Russian Roulette.",
        tool: "roulette",
        outcomes: [
          { condition: "If the gun clicks", who: "You", kind: "give", amount: 2 },
          { condition: "If the gun goes bang", who: "You", kind: "drink", amount: 6 }
        ]
      },
      {
        name: "Wrong Gun, Buddy",
        setup: "Pull the trigger in Russian Roulette, up to 5 times. You may stop after any click.",
        tool: "roulette",
        outcomes: [
          { condition: "If you stop after a click", who: "You", kind: "give", amount: "3 per click" },
          { condition: "If the gun goes bang", who: "You", kind: "shotgun", text: "Shotgun and give nothing" }
        ]
      },
      {
        name: "Loaded Hot Potato",
        previousName: "Hot Potato (Loaded)",
        setup: "Starting with you, players take turns pulling the trigger in Russian Roulette until the gun goes bang.",
        tool: "roulette",
        outcomes: [
          { who: "Player who gets the bang", kind: "drink", amount: 6 }
        ],
        maxPlayers: 8
      },
      {
        name: "Russian Roulette: Duel",
        setup: "Choose an opponent. Take turns pulling the trigger in Russian Roulette, starting with you, until the gun goes bang.",
        tool: "roulette",
        outcomes: [
          { who: "Player who gets the bang", kind: "drink", amount: 6 }
        ]
      },
      {
        name: "Russian Roulette: Place Your Bets",
        setup: "Everyone else guesses 'click' or 'bang'. Pull the trigger once in Russian Roulette.",
        tool: "roulette",
        outcomes: [
          { who: "Each player who guessed wrong", kind: "drink", amount: 3 },
          { condition: "If the gun goes bang", who: "Each player who guessed bang", kind: "give", amount: 3 },
          { condition: "If the gun goes bang", who: "You", kind: "drink", amount: 3 }
        ]
      },
      {
        name: "Russian Roulette: Double Trouble",
        setup: "Pull the trigger twice in Russian Roulette.",
        tool: "roulette",
        outcomes: [
          { condition: "If both pulls click", who: "You", kind: "give", amount: 6 },
          { condition: "If the gun goes bang", who: "You", kind: "drink", amount: 6 }
        ]
      },
      {
        name: "Quack Casino",
        setup: "Everyone picks a duck and bets 1–5 drinks, then start the race.",
        tool: "duck-race",
        outcomes: [
          { who: "Each player whose duck wins", kind: "give", amount: "their bet" },
          { who: "Each player whose duck loses", kind: "drink", amount: "their bet" }
        ]
      },
      {
        name: "Lone Duck",
        setup: "Play alone. Pick a duck, bet 1–5 drinks and start the race.",
        tool: "duck-race",
        outcomes: [
          { condition: "If your duck wins", who: "You", kind: "give", amount: "double your bet" },
          { condition: "If your duck does not win", who: "You", kind: "drink", amount: "your bet" }
        ]
      },
      {
        name: "Duck Off",
        setup: "Choose an opponent. Pick different ducks, each bet 1–5 drinks, then start the race.",
        tool: "duck-race",
        outcomes: [
          { who: "Player with the faster duck", kind: "give", amount: "their bet" },
          { who: "Player with the slower duck", kind: "drink", amount: "their bet" }
        ]
      },
      {
        name: "Duck Race: Head to Head",
        setup: "Choose an opponent. Pick different ducks, then start the race.",
        tool: "duck-race",
        outcomes: [
          { who: "Player with the slower duck", kind: "drink", amount: 4 }
        ]
      },
      {
        name: "Duck Race: Golden Race",
        setup: "Everyone picks a duck and bets 1–6 drinks, then start the race.",
        tool: "duck-race",
        outcomes: [
          { who: "Each player whose duck wins", kind: "give", amount: "double their bet" },
          { who: "Each player whose duck loses", kind: "drink", amount: "double their bet" }
        ]
      },
      {
        name: "Duck It All",
        setup: "Everyone picks a duck and bets 4 drinks, then start the race.",
        tool: "duck-race",
        outcomes: [
          { who: "Each player whose duck wins", kind: "give", amount: 4 },
          { who: "Each player whose duck loses", kind: "drink", amount: 4 }
        ]
      },
      {
        name: "Sitting Duck",
        setup: "Everyone picks the duck they think will finish last, then start the race.",
        tool: "duck-race",
        outcomes: [
          { who: "Each player who guesses right", kind: "give", amount: 3 },
          { who: "Each player who guesses wrong", kind: "drink", amount: 3 }
        ]
      },
      {
        name: "Duck Race: Switcheroo",
        setup: "Everyone picks a duck, then start the race. Each player may switch ducks once during the first 5 seconds.",
        tool: "duck-race",
        outcomes: [
          { who: "Each player who switches ducks", kind: "drink", amount: 1 },
          { who: "Each player whose final duck wins", kind: "give", amount: 2 },
          { who: "Each player whose final duck loses", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "Duck Race: Underbird",
        setup: "Bet 1–4 drinks on The Underbird and start the race.",
        tool: "duck-race",
        outcomes: [
          { condition: "If the Underbird wins", who: "You", kind: "give", amount: "triple your bet" },
          { condition: "If the Underbird does not win", who: "You", kind: "drink", amount: "your bet" }
        ]
      },
      {
        name: "Quack or Nothing",
        setup: "Play alone. Pick a duck and start the race. If you win, take the reward or race again for more.",
        tool: "duck-race",
        outcomes: [
          { condition: "If you win and take the reward", who: "You", kind: "give", amount: 3 },
          { condition: "If you win again", who: "You", kind: "give", amount: 12 },
          { condition: "If you lose the second race", who: "You", kind: "drink", amount: 6 },
          { condition: "If you lose the first race", who: "You", kind: "drink", amount: 3 }
        ]
      },
      {
        name: "Ball Knows Best",
        setup: "Drop exactly one Plinko ball.",
        tool: "plinko",
        outcomes: [
          { who: "You", text: "Perform the result" }
        ],
        plinko: { mode: "one", dropLimit: 1 }
      },
      {
        name: "Ball Pit Party",
        setup: "The card rolls a d4. Drop exactly that many balls in Plinko.",
        tool: "plinko",
        outcomes: [
          { who: "You", text: "Perform every result" }
        ],
        plinko: { mode: "d4" }
      },
      {
        name: "Plan B",
        setup: "Drop two Plinko balls.",
        tool: "plinko",
        outcomes: [
          { who: "You", text: "Choose and perform one result. Ignore the other" }
        ],
        plinko: { mode: "choose-one", dropLimit: 2 }
      },
      {
        name: "Bounce Back",
        setup: "Choose another player, then drop one Plinko ball.",
        tool: "plinko",
        outcomes: [
          { who: "Chosen player", text: "Perform the result instead of you" }
        ],
        plinko: { mode: "target", dropLimit: 1 }
      },
      {
        name: "Misery Loves Company",
        setup: "Choose another player as the target, then drop one Plinko ball.",
        tool: "plinko",
        outcomes: [
          { who: "You and the target", text: "Both perform the full result" }
        ],
        plinko: { mode: "shared", dropLimit: 1 }
      },
      {
        name: "Double or Nothing",
        setup: "Drop one Plinko ball. Accept the result or reject it and drop two new balls.",
        tool: "plinko",
        outcomes: [
          { condition: "If you accept the first result", who: "You", text: "Perform the first result" },
          { condition: "If you drop two new balls", who: "You", text: "Perform both new results and ignore the first" }
        ],
        plinko: { mode: "double-or-nothing", dropLimit: 3 }
      },
      {
        name: "Ball Storm",
        setup: "Press Drop all in Plinko to release one ball per player.",
        tool: "plinko",
        outcomes: [
          { who: "Each player", text: "Perform the result next to their own name" }
        ],
        plinko: { mode: "ball-storm" }
      },
      {
        name: "Golden Ball",
        setup: "Drop one Plinko ball. Drink and Shot amounts stay the same.",
        tool: "plinko",
        outcomes: [
          { condition: "If the result includes Give", who: "You", kind: "give", text: "Double the Give amount" }
        ],
        plinko: { mode: "golden", dropLimit: 1, giveMultiplier: 2 }
      },
      {
        name: "Cursed Ball",
        setup: "Drop one Plinko ball. Give and Shot amounts stay the same.",
        tool: "plinko",
        outcomes: [
          { condition: "If the result includes Drink", who: "You", kind: "drink", text: "Double the Drink amount" }
        ],
        plinko: { mode: "cursed", dropLimit: 1, drinkMultiplier: 2 }
      },
      {
        name: "Lucky Seven",
        setup: "Roll 2 d6.",
        tool: "dice",
        outcomes: [
          { condition: "If the total is 7", who: "You", kind: "give", amount: 7 },
          { condition: "If the total is anything else", who: "You", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "Dice Duel",
        setup: "Pick a player. You both roll a d20. Drinks are capped at 8.",
        tool: "dice",
        outcomes: [
          { who: "Lower roller", kind: "drink", amount: "the difference" }
        ]
      },
      {
        name: "Mini Pot",
        previousName: "Mini Pot (d20)",
        setup: "Pick a player. You each put 1–6 drinks in the pot and roll a d20. Reroll ties.",
        tool: "dice",
        outcomes: [
          { who: "Lower roller", kind: "drink", amount: "the whole pot" }
        ]
      },
      {
        name: "Higher or Lower",
        setup: "Roll a d20, then predict whether the next roll will be higher or lower. Roll again.",
        tool: "dice",
        outcomes: [
          { condition: "If your guess is right", who: "You", kind: "give", amount: 3 },
          { condition: "If your guess is wrong", who: "You", kind: "drink", amount: 3 },
          { condition: "If the rolls tie", who: "Everyone", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "Bounty Roll",
        setup: "Pick an opponent. You both roll a d20.",
        tool: "dice",
        outcomes: [
          { condition: "If you win", who: "Opponent", kind: "drink", amount: 4 },
          { condition: "If you lose", who: "You", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "The Bank",
        setup: "Until your next turn, the Bank gains 1 each time another player drinks (max 10). On your next turn, call heads or tails and flip.",
        duration: "Until your next turn",
        tool: "coin-flip",
        outcomes: [
          { condition: "If you call it right", who: "You", kind: "give", amount: "the Bank total" },
          { condition: "If you call it wrong", who: "You", kind: "drink", amount: "the Bank total" }
        ],
        effect: { type: EFFECT_TYPES.BANK, untilNextTurn: true },
        statusOnly: true
      },
      {
        name: "High Roller",
        setup: "Everyone rolls a d6. Reroll ties.",
        tool: "dice",
        outcomes: [
          { who: "Highest roller", kind: "give", amount: 3 },
          { who: "Lowest roller", kind: "drink", amount: 3 }
        ],
        maxPlayers: 6
      },
      {
        name: "Stats Equalizer",
        setup: "Check Stats. Find the gap between the most and the fewest Drinks taken. The gap is capped at 6.",
        tool: "stats",
        outcomes: [
          { who: "Each player with the most Drinks taken", kind: "give", text: "Give the gap to the player(s) with the fewest" },
          { who: "Each player with the fewest Drinks taken", kind: "drink", text: "Drink what is given" }
        ],
        leaderboardTopic: "drinks_taken_spread"
      },
      {
        name: "Ditto Bait",
        previousName: "Ditto Bait (4 Turns)",
        duration: 4,
        outcomes: [
          { condition: "If Ditto triggers for anyone", who: "You", kind: "give", amount: 6 }
        ],
        effect: { type: EFFECT_TYPES.DITTO_BAIT, turns: 4 }
      },
      {
        name: "Call Your Shot",
        setup: "Call heads or tails, then flip the coin.",
        tool: "coin-flip",
        outcomes: [
          { condition: "If you call it right", who: "You", kind: "give", amount: 3 },
          { condition: "If you call it wrong", who: "You", kind: "drink", amount: 3 }
        ]
      },
      {
        name: "Call It, Pal",
        setup: "Pick a caller. The caller calls heads or tails, then you flip the coin.",
        tool: "coin-flip",
        outcomes: [
          { condition: "If the caller calls it right", who: "You", kind: "drink", amount: 3 },
          { condition: "If the caller calls it wrong", who: "Caller", kind: "drink", amount: 3 }
        ],
        minPlayers: 2
      },
      {
        name: "Wheel Hijack",
        setup: "Before spinning the wheel, ask if anyone volunteers to take the result. Then spin.",
        tool: "spin-wheel",
        outcomes: [
          { condition: "If someone volunteers", who: "Volunteer", text: "Take the result" },
          { condition: "If nobody volunteers", who: "You", text: "Perform double the result" }
        ]
      },
      {
        name: "Sugar Daddy Tax",
        setup: "Check Stats.",
        tool: "stats",
        outcomes: [
          { who: "Each player with the most Drinks given", kind: "drink", amount: 2 }
        ],
        leaderboardTopic: "drinks_given_max"
      },
      {
        name: "Least Penalized Bonus",
        setup: "Check Stats.",
        tool: "stats",
        outcomes: [
          { who: "Each player with the fewest Penalties", kind: "give", amount: 2 }
        ],
        leaderboardTopic: "penalties_min"
      },
      {
        name: "Lightweight Tax",
        setup: "Check Stats.",
        tool: "stats",
        outcomes: [
          { who: "Each player with the fewest Drinks taken", kind: "drink", amount: 1 }
        ],
        leaderboardTopic: "drinks_taken_min"
      },
      {
        name: "Training Wheels Off",
        setup: "Check Stats. Find the gap between the fewest and the second-fewest Drinks taken. The gap is capped at 8.",
        tool: "stats",
        outcomes: [
          { who: "Player with the fewest Drinks taken", kind: "drink", amount: "the gap" }
        ],
        leaderboardTopic: "drinks_taken_bottom_gap",
        minPlayers: 2
      },
      {
        name: "Party Sponsor",
        setup: "Check Stats.",
        tool: "stats",
        outcomes: [
          { who: "Each player with the most Drinks taken", kind: "give", amount: 3 }
        ],
        leaderboardTopic: "drinks_taken_max"
      },
      {
        name: "Table for One",
        outcomes: [
          { who: "Each single player", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "Love Tax",
        outcomes: [
          { who: "Each player in a relationship", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "Flush Fund",
        outcomes: [
          { who: "Last to use the bathroom", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "Lilo and Stitch",
        outcomes: [
          { who: "You", kind: "drink", amount: "1 per sibling you have" }
        ]
      },
      {
        name: "Sloth",
        setup: "Lie on your back.",
        outcomes: [
          { who: "You", kind: "drink", amount: 3 }
        ]
      },
      {
        name: "To The Western Sky",
        outcomes: [
          { who: "Left neighbor", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "Social Distancing",
        outcomes: [
          { who: "Each player sitting less than 1 meter from another player", kind: "drink", amount: 2 }
        ]
      },
      {
        name: "Host Tax",
        outcomes: [
          { who: "Host", kind: "drink", amount: "1 per player at the table" }
        ]
      },
      {
        name: "Last Arrival",
        setup: "Find the most recent Drink card value in Card History.",
        outcomes: [
          { who: "Last to arrive", kind: "drink", amount: "that amount" }
        ]
      },
      {
        name: "Battery Debt",
        setup: "Everyone shows their phone’s battery percentage. Drinks are capped at 8.",
        outcomes: [
          { who: "Player with the lowest battery", kind: "drink", amount: "1 per 10 percentage points below the highest battery" }
        ]
      },
      {
        name: "Notification Curse",
        previousName: "Notification Curse (10 Turns)",
        duration: 10,
        outcomes: [
          { condition: "If your phone gets a notification", who: "You", kind: "drink", amount: 1 }
        ],
        effect: { type: EFFECT_TYPES.NOTIFICATION_CURSE, turns: 10 }
      },
      {
        name: "Last to Drink",
        outcomes: [
          { who: "Player who drank most recently", kind: "drink", amount: 3 }
        ]
      },
      {
        name: "Generation Gap Bill",
        setup: "Find the oldest and youngest players.",
        outcomes: [
          { who: "Oldest player", kind: "drink", amount: "the age difference" }
        ]
      },
      {
        name: "Generation Gap Rebate",
        setup: "Find the oldest and youngest players.",
        outcomes: [
          { who: "Youngest player", kind: "drink", amount: "the age difference" }
        ]
      },
      {
        name: "Pessimist's Penalty",
        outcomes: [
          { who: "Each player whose glass is less than half full", kind: "drink", text: "Finish the drink" }
        ]
      },
      {
        name: "Straight-Line Test",
        setup: "Walk in a straight line.",
        outcomes: [
          { condition: "If you succeed", who: "You", kind: "give", amount: 2 },
          { condition: "If you fail", who: "You", kind: "drink", text: "Drink water" }
        ]
      },
      {
        name: "Encore",
        setup: "Find the last Drink card in Card History. Drink its amount yourself, even if it was an Everyone drinks card.",
        outcomes: [
          { who: "You", text: "Drink that amount", kind: "drink" }
        ]
      },
      {
        name: "Left-Handed Justice",
        outcomes: [
          { condition: "If you're left-handed", who: "You", kind: "give", amount: 2 },
          { condition: "Otherwise", who: "You", kind: "drink", amount: 1 }
        ],
        note: "Yes, it’s unfair."
      },
      {
        name: "Give Echo",
        setup: "Look up the last Give value in Card History.",
        outcomes: [
          { condition: "If Card History has a Give card", who: "You", kind: "give", amount: "that value" },
          { condition: "If Card History has no Give card", who: "You", kind: "give", amount: 2 }
        ]
      },
      {
        name: "Rewind",
        setup: "Choose an earlier Drink card from Card History. Pick a player to perform it."
      },
      {
        name: "No U",
        setup: "Find the most recent Drink card aimed at you. Pick another player to drink it instead.",
        outcomes: [
          { condition: "If there is no such Drink card", who: "You", kind: "drink", amount: 1 }
        ]
      },
      {
        name: "Bounty Hunter",
        previousName: "Bounty Hunter (6 Turns)",
        setup: "Put a bounty on a target. The first player to make them say \"yes\" claims it.",
        duration: 6,
        outcomes: [
          { condition: "If someone makes the target say \"yes\"", who: "First to do it", kind: "give", amount: 4 },
          { condition: "If nobody does it in time", who: "Target", kind: "give", amount: 4 }
        ]
      },
      {
        name: "Politician Mode",
        previousName: "Politician Mode (4 Turns)",
        setup: "Choose a target. The target may only tell lies.",
        duration: 4,
        outcomes: [
          { condition: "If the target tells the truth", who: "Target", kind: "drink", amount: 2 }
        ],
        effect: { type: EFFECT_TYPES.LIE_MODE, turns: 4, needsTarget: true }
      },
      {
        name: "Domino Curse",
        previousName: "Domino Curse (6 Turns)",
        setup: "Choose a target.",
        duration: 6,
        outcomes: [
          { condition: "Whenever the target drinks", who: "All other players", kind: "drink", amount: 1 }
        ],
        effect: { type: EFFECT_TYPES.DOMINO_CURSE, turns: 6, needsTarget: true }
      },
      {
        name: "Nemesis Mark",
        previousName: "Nemesis Mark (3 Turns)",
        setup: "Pick one nemesis.",
        duration: 3,
        outcomes: [
          { condition: "Whenever your nemesis drinks", who: "You", kind: "give", text: "May give 1" }
        ],
        effect: { type: EFFECT_TYPES.NEMESIS_MARK, turns: 3, needsTarget: true }
      },
      {
        name: "Forbidden Word",
        previousName: "Forbidden Word (8 Turns)",
        setup: "Choose a forbidden word.",
        duration: 8,
        outcomes: [
          { condition: "If someone says the word", who: "That player", kind: "drink", amount: 1 }
        ],
        effect: { type: EFFECT_TYPES.FORBIDDEN_WORD, turns: 8 }
      },
      {
        name: "Question Master",
        previousName: "Question Master (6 Turns)",
        setup: "Anyone who answers your question drinks 2.",
        duration: 6,
        effect: { type: EFFECT_TYPES.QUESTION_MASTER, turns: 6 }
      },
      {
        name: "Double Drinks",
        previousName: "Double Drinks (5 Turns)",
        duration: 5,
        outcomes: [
          { condition: "Whenever you drink", who: "You", kind: "drink", text: "Drink double" }
        ],
        effect: { type: EFFECT_TYPES.DOUBLE_DRINKS, turns: 5 }
      },
      {
        name: "Double Drinks Target",
        previousName: "Double Drinks Target (5 Turns)",
        setup: "Pick a target.",
        duration: 5,
        outcomes: [
          { condition: "Whenever the target drinks", who: "Target", kind: "drink", text: "Drink double" }
        ],
        effect: { type: EFFECT_TYPES.DOUBLE_DRINKS, turns: 5, needsTarget: true }
      },
      {
        name: "Share Penalty",
        setup: "Pick another player. Then reveal one Penalty card: you both take it.",
        outcomes: [
          { who: "You and the chosen player", text: "Take the same Penalty" }
        ],
        action: ACTION_CODES.SHARE_PENALTY_LOCKED
      },
      {
        name: "Fun for Whole Family",
        setup: "Roll the Penalty Deck once.",
        outcomes: [
          { who: "Everyone", text: "Take the same Penalty" }
        ],
        action: ACTION_CODES.PENALTY_ALL_MANUAL
      },
      {
        name: "Water Break",
        setup: "Choose water or Shot.",
        outcomes: [
          { condition: "If you choose water", who: "You", kind: "drink", text: "Drink some water" },
          { condition: "If you choose Shot", who: "You", kind: "shot" }
        ]
      },
      {
        name: "Little Unfair",
        outcomes: [
          { condition: "If you hold an item", who: "You", kind: "give", amount: 3 },
          { condition: "If you hold no items", who: "You", kind: "drink", amount: 3 }
        ],
        itemRelated: true
      },
      {
        name: "Clean Sheet Punishment",
        setup: "Check your Penalties in Stats.",
        tool: "stats",
        outcomes: [
          { condition: "If you haven't taken any Penalties yet", who: "You", text: "Draw a Penalty card" },
          { condition: "If you have taken a Penalty", text: "Nothing happens" }
        ],
        leaderboardTopic: "player_penalties"
      },
      {
        name: "Philanthropist Award",
        setup: "Check Stats.",
        tool: "stats",
        outcomes: [
          { who: "Each player with the most Drinks given", kind: "give", amount: 3 }
        ],
        leaderboardTopic: "drinks_given_max"
      },
      {
        name: "Quiet Hands",
        setup: "Check Stats.",
        tool: "stats",
        outcomes: [
          { who: "Each player with the fewest Drinks given", kind: "drink", amount: 2 }
        ],
        leaderboardTopic: "drinks_given_min"
      },
      {
        name: "Sponge Payout",
        setup: "Check Stats.",
        tool: "stats",
        outcomes: [
          { who: "Each player with the most Drinks taken", kind: "give", amount: 2 }
        ],
        leaderboardTopic: "drinks_taken_max"
      },
      {
        name: "Penalty Veteran Reward",
        setup: "Check Stats.",
        tool: "stats",
        outcomes: [
          { who: "Each player with the most Penalties", kind: "give", amount: 5 }
        ],
        leaderboardTopic: "penalties_max"
      },
      {
        name: "Untouched Tank",
        setup: "Check your Drinks taken in Stats.",
        tool: "stats",
        outcomes: [
          { condition: "If you haven't drunk anything yet", who: "You", kind: "drink", amount: 9 },
          { condition: "If you have already drunk", text: "Nothing happens" }
        ],
        leaderboardTopic: "player_drinks_taken"
      },
      {
        name: "No-Show Giver",
        setup: "Check your Drinks given in Stats.",
        tool: "stats",
        outcomes: [
          { condition: "If you haven't given any drinks yet", who: "You", kind: "drink", amount: 9 },
          { condition: "If you have already given drinks", text: "Nothing happens" }
        ],
        leaderboardTopic: "player_drinks_given"
      },
      {
        name: "Mix Master",
        setup: "Check Stats. Add each player's Drinks taken and Drinks given together.",
        tool: "stats",
        outcomes: [
          { who: "Each player with the highest combined total", text: "Drink 3 and give 3" }
        ],
        leaderboardTopic: "mix_total_max"
      },



      {
        name: "Who Knows You",
        setup: "Pick any player and ask them a question about yourself.",
        outcomes: [
          { condition: "If they answer wrong", who: "That player", kind: "drink", amount: 3 },
          { condition: "If they answer right", who: "You", kind: "drink", amount: 3 }
        ],
        action: ACTION_CODES.WHO_KNOWS_YOU
      },
      {
        name: "Double Down",
        previousName: "Double or Nothing (d6)",
        setup: "Choose Drink 4 or let the card roll a d6.",
        outcomes: [
          { condition: "If you choose Drink 4", who: "You", kind: "drink", amount: 4, choice: true },
          { condition: "If the card rolls 4–6", who: "You", kind: "drink", amount: 0 },
          { condition: "If the card rolls 1–3", who: "You", kind: "drink", amount: 8 }
        ],
        action: ACTION_CODES.DOUBLE_OR_NOTHING_D6
      },

      // ===== NEW ONE-SHOT LOGIC CARDS =====
      {
        name: "Risky Roll",
        previousName: "Risky Roll (d20)",
        setup: "Roll a d20.",
        tool: "dice",
        outcomes: [
          { condition: "If you roll 1", who: "You", kind: "drink", text: "Finish your drink" },
          { condition: "If you roll 20", who: "Everyone else", kind: "drink", text: "Finish their drink" },
          { condition: "If you roll 2–19", text: "Nothing happens" }
        ],
        action: ACTION_CODES.RISKY_ROLL_D20
      },
      {
        name: "The Collector",
        outcomes: [
          { condition: "If you hold the most items (ties count)", who: "You", kind: "drink", amount: "1 per item you hold" },
          { condition: "If someone holds more items, or nobody holds any", text: "Nothing happens" }
        ],
        action: ACTION_CODES.COLLECTOR
      },
      {
        name: "The Minimalist",
        outcomes: [
          { condition: "If you hold no items", who: "You", kind: "give", amount: "1 per item held by other players" },
          { condition: "If you hold an item", text: "Nothing happens" }
        ],
        action: ACTION_CODES.MINIMALIST
      },
      {
        name: "Drink and Draw Again",
        outcomes: [
          { who: "You", text: "Drink 1 and draw new cards without passing your turn", kind: "drink" }
        ],
        action: ACTION_CODES.DRINK_AND_DRAW_AGAIN
      },
      {
        name: "Chaos Button",
        setup: "Choose a group drink or an extra draw.",
        outcomes: [
          { condition: "If you choose the group drink", who: "Everyone", kind: "drink", amount: 3, choice: true },
          { condition: "If you choose an extra draw", who: "You", kind: "drink", text: "Drink 1 and draw one extra card", choice: true }
        ],
        action: ACTION_CODES.CHAOS_BUTTON
      },
      {
        name: "Selfish Switch",
        setup: "Choose Drink or Give.",
        outcomes: [
          { condition: "If you choose Drink", who: "You", kind: "drink", amount: 4, choice: true },
          { condition: "If you choose Give", who: "You", kind: "give", amount: 6, choice: true }
        ],
        action: ACTION_CODES.SELFISH_SWITCH
      },
      {
        name: "Mercy or Mayhem",
        setup: "Choose a group drink or pick one player.",
        outcomes: [
          { condition: "If you choose the group drink", who: "Everyone", kind: "drink", amount: 1, choice: true },
          { condition: "If you pick a player", who: "Chosen player", kind: "drink", amount: 4, choice: true }
        ],
        action: ACTION_CODES.MERCY_OR_MAYHEM
      },
      {
        name: "Last Call Insurance",
        setup: "Choose Shot or a group drink.",
        outcomes: [
          { condition: "If you choose Shot", who: "You", kind: "shot", choice: true },
          { condition: "If you choose the group drink", who: "Everyone", kind: "drink", amount: 2, choice: true }
        ],
        action: ACTION_CODES.LAST_CALL_INSURANCE
      },
      {
        name: "Penalty Insurance",
        setup: "Choose a Penalty card or drink to avoid it.",
        outcomes: [
          { condition: "If you choose a Penalty card", who: "You", text: "Draw a Penalty card now", choice: true },
          { condition: "If you choose to avoid the penalty", who: "You", kind: "drink", amount: 5, choice: true }
        ],
        action: ACTION_CODES.PENALTY_INSURANCE
      },
      {
        name: "Deal with Devil",
        setup: "Choose whether to take the deal.",
        outcomes: [
          { condition: "If you take the deal", who: "You", kind: "give", text: "Give 6, then draw a Penalty card", choice: true },
          { condition: "If you decline the deal", who: "You", kind: "drink", amount: 4, choice: true }
        ],
        action: ACTION_CODES.DEAL_WITH_DEVIL
      },
      {
        name: "Immunity or Suffer",
        setup: "Choose to gain or skip an Immunity item.",
        outcomes: [
          { condition: "If you gain Immunity", who: "You", kind: "drink", text: "Gain the item and drink 5", choice: true },
          { condition: "If you skip the item", who: "You", kind: "drink", amount: 2, choice: true }
        ],
        action: ACTION_CODES.IMMUNITY_OR_SUFFER
      },
      {
        name: "Item Buyout",
        setup: "Choose to discard 1 item or keep your items.",
        outcomes: [
          { condition: "If you discard 1 item", who: "You", kind: "give", amount: 8, choice: true },
          { condition: "If you keep your items", who: "You", kind: "drink", amount: 3, choice: true }
        ],
        action: ACTION_CODES.ITEM_BUYOUT
      },
      {
        name: "Final Offer",
        setup: "Choose Shot or an extra draw.",
        outcomes: [
          { condition: "If you choose Shot", who: "You", kind: "shot", text: "Shot and end your turn", choice: true },
          { condition: "If you choose the extra draw", who: "You", kind: "drink", text: "Drink 5 and draw one extra card", choice: true }
        ],
        action: ACTION_CODES.FINAL_OFFER
      },
      {
        name: "Cold Exit",
        setup: "Choose to end your turn or redraw cards.",
        outcomes: [
          { condition: "If you choose to end your turn", who: "You", kind: "drink", text: "Drink 4 and end your turn", choice: true },
          { condition: "If you choose to redraw", who: "You", kind: "give", text: "Give 2 and redraw cards", choice: true }
        ],
        action: ACTION_CODES.COLD_EXIT
      },
      {
        name: "All-In Tax",
        setup: "Choose Drink or Give.",
        outcomes: [
          { condition: "If you choose Drink", who: "You", kind: "drink", amount: 3, choice: true },
          { condition: "If you choose Give", who: "You", kind: "give", text: "Give 3 and draw a Penalty card", choice: true }
        ],
        action: ACTION_CODES.ALL_IN_TAX
      },
      {
        name: "Effect Surge",
        outcomes: [
          { condition: "If any timed effect is active right now", who: "Everyone", kind: "drink", amount: 3 },
          { condition: "If no timed effect is active", text: "Nothing happens" }
        ],
        action: ACTION_CODES.IF_ACTIVE_EFFECTS_EVERYBODY_DRINKS_3
      },
      {
        name: "Calm Table Tax",
        outcomes: [
          { condition: "If no timed effect is active right now", who: "Everyone", kind: "drink", amount: 3 },
          { condition: "If any timed effect is active", text: "Nothing happens" }
        ],
        action: ACTION_CODES.IF_NO_ACTIVE_EFFECTS_EVERYBODY_DRINKS_3
      },
      {
        name: "Mutual Damage",
        setup: "Pick yourself, pick another player, or choose Everyone else.",
        outcomes: [
          { condition: "If you pick yourself", who: "Only you", kind: "drink", amount: 3 },
          { condition: "If you pick another player", who: "You and the chosen player", kind: "drink", amount: 3 },
          { condition: "If you choose Everyone else", who: "Everyone except you", kind: "drink", amount: 1, choice: true }
        ],
        action: ACTION_CODES.MUTUAL_DAMAGE
      },
      {
        name: "King's Tax",
        previousName: "King's Tax (6 Turns)",
        setup: "Choose a temporary king.",
        duration: 6,
        outcomes: [
          { condition: "If someone interrupts the king", who: "That player", kind: "drink", amount: 2 }
        ],
        effect: { type: EFFECT_TYPES.KINGS_TAX, turns: 6, needsTarget: true }
      },
      {
        name: "Delayed Reaction",
        previousName: "Delayed Reaction (3 Turns)",
        setup: "Wait 2 seconds before answering anyone.",
        duration: 3,
        outcomes: [
          { condition: "If you answer in under 2 seconds", who: "You", kind: "drink", amount: 1 }
        ],
        effect: { type: EFFECT_TYPES.DELAYED_REACTION, turns: 3 }
      },
      {
        name: "Identity Crisis",
        previousName: "Identity Crisis (4 Turns)",
        setup: "Choose two players. Everyone calls them by each other's names.",
        duration: 4,
        outcomes: [
          { condition: "If someone uses the wrong name", who: "That player", kind: "drink", amount: 1 }
        ],
        effect: { type: EFFECT_TYPES.NAME_SWAP, turns: 4 }
      },
      {
        name: "Table Manners",
        previousName: "Table Manners (4 Turns)",
        setup: "Everyone must put their drink on the table before speaking.",
        duration: 4,
        outcomes: [
          { condition: "If someone speaks holding their drink", who: "That player", kind: "drink", amount: 1 }
        ],
        effect: { type: EFFECT_TYPES.GLASS_DOWN, turns: 4 }
      },

      // ===== EFFECT CARDS =====
      {
        name: "Trading Places",
        previousName: "Trading Places (4 Turns)",
        setup: "Choose another player as the target.",
        duration: 4,
        outcomes: [
          { condition: "Whenever you would drink", who: "Target", kind: "drink", text: "Drink instead" },
          { condition: "Whenever the target would drink", who: "You", kind: "drink", text: "Drink instead" }
        ],
        minPlayers: 2,
        effect: { type: EFFECT_TYPES.TRADING_PLACES, turns: 4, needsTarget: true, allowSelf: false }
      },
      {
        name: "Opposite Day",
        previousName: "Opposite Day (3 Turns)",
        duration: 3,
        outcomes: [
          { condition: "Whenever someone would give", who: "That player", kind: "drink", text: "Drink instead" },
          { condition: "Whenever someone would drink", who: "That player", kind: "give", text: "Give instead" }
        ],
        effect: { type: EFFECT_TYPES.OPPOSITE_DAY, turns: 3, global: true }
      },
      {
        name: "Formal Dinner",
        previousName: "Formal Dinner (4 Turns)",
        setup: "Everyone must address each other as 'Sir' or 'Madam'.",
        duration: 4,
        outcomes: [
          { condition: "If someone slips", who: "That player", kind: "drink", amount: 2 }
        ],
        effect: { type: EFFECT_TYPES.FORMAL_DINNER, turns: 4, global: true }
      },
      {
        name: "Guardian Angel",
        previousName: "Guardian Angel (4 Turns)",
        setup: "Choose another player as the target.",
        duration: 4,
        outcomes: [
          { condition: "The first time the target would drink", who: "You", kind: "drink", text: "Drink instead" }
        ],
        minPlayers: 2,
        effect: { type: EFFECT_TYPES.GUARDIAN_ANGEL, turns: 4, needsTarget: true, allowSelf: false }
      },
      {
        name: "Nameless",
        previousName: "Nameless (4 Turns)",
        setup: "Choose a player. Nobody may say the chosen player's name.",
        duration: 4,
        outcomes: [
          { condition: "If someone says the chosen player's name", who: "That player", kind: "drink", amount: 2 }
        ],
        effect: { type: EFFECT_TYPES.NAMELESS, turns: 4, needsTarget: true }
      },
      {
        name: "Meat Shield",
        previousName: "Meat Shield (4 Turns)",
        setup: "Choose another player as the target.",
        duration: 4,
        outcomes: [
          { condition: "Whenever you would drink", who: "Target", kind: "drink", amount: "half, rounded up" },
          { condition: "Whenever you would drink", who: "You", kind: "drink", amount: "the rest" }
        ],
        minPlayers: 2,
        effect: { type: EFFECT_TYPES.MEAT_SHIELD, turns: 4, needsTarget: true, allowSelf: false }
      },
      {
        name: "Sidekick",
        previousName: "Sidekick (6 Turns)",
        setup: "Choose another player as the target.",
        duration: 6,
        outcomes: [
          { condition: "Whenever you give drinks", who: "Target", kind: "give", text: "May give 1 too" }
        ],
        minPlayers: 2,
        effect: { type: EFFECT_TYPES.SIDEKICK, turns: 6, needsTarget: true, allowSelf: false }
      },
      {
        name: "Left Hand Rule",
        previousName: "Left Hand Rule (6 Turns)",
        setup: "Everyone drinks with their left hand.",
        duration: 6,
        outcomes: [
          { condition: "If someone drinks right-handed", who: "That player", kind: "drink", amount: 2 }
        ],
        effect: { type: EFFECT_TYPES.LEFT_HAND, turns: 6 }
      },
      {
        name: "Witness Protection",
        previousName: "Witness Protection (10 Turns)",
        setup: "Do not say any names.",
        duration: 10,
        outcomes: [
          { condition: "If you say a name", who: "You", kind: "drink", amount: 2 }
        ],
        effect: { type: EFFECT_TYPES.NO_NAMES, turns: 10 }
      },
      {
        name: "Swear Jar",
        previousName: "Swear Jar (10 Turns)",
        duration: 10,
        outcomes: [
          { condition: "If someone swears", who: "First to swear", kind: "drink", amount: 4 }
        ],
        effect: { type: EFFECT_TYPES.NO_SWEARING, turns: 10 }
      },
      {
        name: "Touch Grass",
        previousName: "Touch Grass (10 Turns)",
        setup: "Everyone keeps their phone away.",
        duration: 10,
        outcomes: [
          { condition: "If someone touches their phone", who: "First to touch it", kind: "drink", amount: 2 }
        ],
        effect: { type: EFFECT_TYPES.NO_PHONE_TOUCH, turns: 10 }
      },
      {
        name: "Drink Buddy",
        previousName: "Drink Buddy (Pick a Target)",
        setup: "Choose a target.",
        duration: 6,
        outcomes: [
          { condition: "Whenever you drink", who: "Target", kind: "drink", text: "Drinks too" }
        ],
        effect: { type: EFFECT_TYPES.DRINK_BUDDY, turns: 6, needsTarget: true }
      },
      {
        name: "Ditto Magnet",
        previousName: "Ditto Magnet (Pick a Target)",
        setup: "Pick a player. The effect ends as soon as it triggers.",
        duration: 5,
        outcomes: [
          { condition: "If Ditto triggers for the chosen player", who: "Chosen player", kind: "shot" }
        ],
        effect: { type: EFFECT_TYPES.DITTO_MAGNET, turns: 5, needsTarget: true }
      }
    ]
  },

  penaltyDeck: [
    makePenaltyCard("penalty_drink_3", "Drink 3", 3),
    makePenaltyCard("penalty_drink_4", "Drink 4", 4),
    makePenaltyCard("penalty_drink_5", "Drink 5", 5),
    makePenaltyCard("penalty_drink_6", "Drink 6", 6),
    makePenaltyCard("penalty_shot", "Shot", "Shot"),
    makePenaltyCard("penalty_shotgun", "Shotgun", "Shotgun")
  ],

  itemCards: [
    {
      id: "shield",
      type: "item",
      name: "Shield",
      setup: "Activate Shield from your inventory on your turn.",
      duration: "Until your next penalty",
      outcomes: [{ condition: "When you would take your next penalty", who: "You", text: "Block the penalty" }]
    },
    {
      id: "reveal_free",
      type: "item",
      name: "Reveal Free",
      setup: "Use Reveal Free from your inventory on your turn.",
      outcomes: [
        { condition: "If a Mystery card is hidden", text: "Reveal the Mystery card" },
        { condition: "If no Mystery card is hidden", text: "Spend the item without revealing a card" }
      ]
    },
    {
      id: "mirror",
      type: "item",
      name: "Mirror",
      setup: "Use Mirror from your inventory on your turn.",
      outcomes: [{ text: "Spend Mirror and record its use" }]
    },
    {
      id: "immunity",
      type: "item",
      name: "Immunity",
      setup: "Use Immunity from your inventory at any time.",
      outcomes: [{ who: "You", text: "Spend Immunity and resolve it manually" }]
    },
    {
      id: "skip_turn",
      type: "item",
      name: "Skip Turn",
      setup: "Use Skip Turn from your inventory on your own turn.",
      outcomes: [{ who: "You", text: "End your turn immediately" }]
    }
  ],
};
